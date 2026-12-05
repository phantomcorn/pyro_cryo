package com.example.pyro_cryo;

import com.example.pyro_cryo.entity.Merchant;
import com.example.pyro_cryo.entity.Status;
import com.example.pyro_cryo.repository.MerchantRepository;
import com.example.pyro_cryo.utils.webhooks.entity.EventMessage;
import com.example.pyro_cryo.utils.webhooks.repository.EventMessageRepository;
import com.example.pyro_cryo.utils.webhooks.service.EventMessageService;
import com.example.pyro_cryo.utils.webhooks.service.EventMessageWorker;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.mockito.ArgumentMatchers;
import org.mockito.Mockito;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.after;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.timeout;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@SpringBootTest
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
public class WebhooksIntegrationTest {

    private static final String MERCHANT_USERNAME = "user1"; // seeded by src/test/resources/data.sql
    private static final int AWAIT_SECONDS = 5;

    @MockitoSpyBean
    EventMessageService eventMessageService;

    @Autowired
    EventMessageRepository eventMessageRepository;

    @Autowired
    MerchantRepository merchantRepository;

    @Autowired
    @Qualifier("initThreadPool")
    ThreadPoolTaskExecutor bootTimeWorkers;

    private final List<ExecutorService> executors = new ArrayList<>();
    private HttpClient httpClient;
    private HttpResponse<String> response;
    private Merchant merchant;

    @BeforeEach
    void setUp() {
        // silence the workers EventMessageService starts at boot
        bootTimeWorkers.getThreadPoolExecutor().shutdownNow();

        merchant = merchantRepository.findById(MERCHANT_USERNAME).orElseThrow();

        httpClient = Mockito.mock(HttpClient.class);
        response = Mockito.mock(HttpResponse.class);
        when(httpClient.sendAsync(any(HttpRequest.class), anyBodyHandler()))
                .thenReturn(CompletableFuture.completedFuture(response));
        respondWith(200);
    }

    @AfterEach
    void tearDown() throws InterruptedException {
        stopWorkers();
        eventMessageRepository.deleteAll();
    }

    // ------------------------------------------------------------------ tests

    @Test
    void fetchEventsLoadsUnsentMessagesIntoOutbox() throws InterruptedException {
        seed(Status.DETECTED, Status.CONFIRMED, Status.REORG);
        assertThat(eventMessageService.size()).isEqualTo(3);
    }

    @Test
    void singleWorkerProcessesOutboxThenWaitsForMore() throws InterruptedException {
        List<EventMessage> seeded = seed(Status.DETECTED, Status.CONFIRMED, Status.REORG);
        CountDownLatch processed = countDownOnProcessed(seeded.size());

        ExecutorService executor = spawnWorkers(1);

        assertTrue(processed.await(AWAIT_SECONDS, TimeUnit.SECONDS), "not all messages were processed");
        assertTrue(eventMessageService.isEmpty());
        assertFalse(executor.isTerminated(), "worker must keep waiting on an empty outbox");

        stopWorkers();
        assertProcessedExactly(seeded);
        assertThat(eventMessageRepository.findByIsSent(false)).isEmpty();
    }

    @Test
    void multipleWorkersProcessEachMessageExactlyOnce() throws InterruptedException {
        List<EventMessage> seeded = seed(Status.DETECTED, Status.CONFIRMED, Status.REORG);
        CountDownLatch processed = countDownOnProcessed(seeded.size());

        spawnWorkers(3);

        assertTrue(processed.await(AWAIT_SECONDS, TimeUnit.SECONDS), "not all messages were processed");

        stopWorkers();
        assertProcessedExactly(seeded);
        assertThat(eventMessageRepository.findByIsSent(false)).isEmpty();
    }

    @Test
    void sendsOneWebhookPerMessageToTheMerchantUri() throws InterruptedException {
        List<EventMessage> seeded = seed(Status.DETECTED, Status.CONFIRMED, Status.REORG);
        CountDownLatch processed = countDownOnProcessed(seeded.size());

        spawnWorkers(1);

        assertTrue(processed.await(AWAIT_SECONDS, TimeUnit.SECONDS));
        stopWorkers();

        ArgumentCaptor<HttpRequest> requests = ArgumentCaptor.forClass(HttpRequest.class);
        verify(httpClient, times(seeded.size())).sendAsync(requests.capture(), anyBodyHandler());
        assertThat(requests.getAllValues())
                .allSatisfy(request -> {
                    assertThat(request.uri()).isEqualTo(URI.create(merchant.getUri()));
                    assertThat(request.method()).isEqualTo("POST");
                    assertThat(request.headers().firstValue("Content-Type")).contains("application/json");
                });
    }

    @Test
    void retryableFailureIsRetriedThenLeftUnsent() throws InterruptedException {
        respondWith(500);
        seed(Status.DETECTED);

        spawnWorkers(1);

        // 3 attempts with exponential backoff (~1s, ~2s)
        verify(httpClient, timeout(15_000).times(3)).sendAsync(any(HttpRequest.class), anyBodyHandler());
        verify(eventMessageService, after(500).never()).markAsProcessed(any());
        assertThat(eventMessageRepository.findByIsSent(false)).hasSize(1);
    }

    @Test
    void nonRetryableFailureIsNotRetriedAndLeftUnsent() throws InterruptedException {
        respondWith(400);
        seed(Status.DETECTED);

        spawnWorkers(1);

        // after(...) waits the full period, so a retry (>= ~1s later) would make times(1) fail
        verify(httpClient, after(2_500).times(1)).sendAsync(any(HttpRequest.class), anyBodyHandler());
        verify(eventMessageService, never()).markAsProcessed(any());
        assertThat(eventMessageRepository.findByIsSent(false)).hasSize(1);
    }

    @Test
    void notPaidMessagesSendNoWebhook() throws InterruptedException {
        seed(Status.NOT_PAID);

        spawnWorkers(1);

        verify(httpClient, after(1_000).never()).sendAsync(any(HttpRequest.class), anyBodyHandler());
    }

    // ---------------------------------------------------------------- helpers

    private List<EventMessage> seed(Status... statuses) throws InterruptedException {
        eventMessageRepository.deleteAll();
        while (!eventMessageService.isEmpty()) {
            eventMessageService.take(); // nothing else is consuming, so this never blocks
        }
        List<EventMessage> saved = eventMessageRepository.saveAll(
                Arrays.stream(statuses).map(this::message).toList());
        eventMessageService.fetchEvents();
        return saved;
    }

    private EventMessage message(Status status) {
        String invoiceId = UUID.randomUUID().toString().replace("-", "")
                + UUID.randomUUID().toString().replace("-", ""); // 64 hex chars
        return EventMessage.builder()
                .invoiceId(invoiceId)
                .status(status)
                .isSent(false)
                .merchant(merchant)
                .build();
    }

    private ExecutorService spawnWorkers(int n) {
        ExecutorService executor = Executors.newFixedThreadPool(n);
        executors.add(executor);
        for (int i = 0; i < n; i++) {
            executor.submit(new EventMessageWorker(eventMessageService, httpClient));
        }
        return executor;
    }

    private void stopWorkers() throws InterruptedException {
        for (ExecutorService executor : executors) {
            executor.shutdownNow(); // interrupts a worker blocked in take()
        }
        for (ExecutorService executor : executors) {
            assertTrue(executor.awaitTermination(2, TimeUnit.SECONDS), "worker did not stop");
        }
        executors.clear();
    }

    private CountDownLatch countDownOnProcessed(int expected) {
        CountDownLatch latch = new CountDownLatch(expected);
        doAnswer(invocation -> {
            Object result = invocation.callRealMethod();
            latch.countDown();
            return result;
        }).when(eventMessageService).markAsProcessed(any());
        return latch;
    }

    private void assertProcessedExactly(List<EventMessage> expected) {
        ArgumentCaptor<EventMessage> captor = ArgumentCaptor.forClass(EventMessage.class);
        verify(eventMessageService, times(expected.size())).markAsProcessed(captor.capture());
        assertThat(captor.getAllValues())
                .extracting(EventMessage::getId)
                .containsExactlyInAnyOrderElementsOf(expected.stream().map(EventMessage::getId).toList());
    }

    private void respondWith(int statusCode) {
        when(response.statusCode()).thenReturn(statusCode);
    }

    private static HttpResponse.BodyHandler<String> anyBodyHandler() {
        return ArgumentMatchers.<HttpResponse.BodyHandler<String>>any();
    }
}
