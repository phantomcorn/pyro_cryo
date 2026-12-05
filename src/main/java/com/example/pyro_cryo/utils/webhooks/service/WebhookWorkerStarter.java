package com.example.pyro_cryo.utils.webhooks.service;

import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import org.springframework.stereotype.Component;

import java.net.http.HttpClient;

@Component
@ConditionalOnProperty(name = "webhook.workers.enabled", havingValue = "true", matchIfMissing = true)
public class WebhookWorkerStarter {

    private final EventMessageService eventMessageService;
    private final ThreadPoolTaskExecutor executor;
    private final HttpClient httpClient = HttpClient.newBuilder().build();

    public WebhookWorkerStarter(EventMessageService eventMessageService,
                                @Qualifier("initThreadPool") ThreadPoolTaskExecutor executor) {
        this.eventMessageService = eventMessageService;
        this.executor = executor;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void startWorkers() {
        for (int i = 0; i < executor.getCorePoolSize(); i++) {
            executor.submit(new EventMessageWorker(eventMessageService, httpClient));
        }
    }
}
