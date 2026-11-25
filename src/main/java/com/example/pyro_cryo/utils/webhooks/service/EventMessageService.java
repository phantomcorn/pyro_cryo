package com.example.pyro_cryo.utils.webhooks.service;

import com.example.pyro_cryo.utils.webhooks.entity.EventMessage;
import com.example.pyro_cryo.utils.webhooks.repository.EventMessageRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.http.HttpClient;
import java.util.List;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;

@Service
public class EventMessageService {

    @Autowired
    EventMessageRepository eventMessageRepository;

    BlockingQueue<EventMessage> eventOutbox = new LinkedBlockingQueue<>();

    @Autowired
    ThreadPoolTaskExecutor ex;

    public EventMessageService() {
        HttpClient httpClient = HttpClient.newBuilder().build();
        for (int i = 0; i < ex.getCorePoolSize(); i++) {
            ex.submit(new EventMessageWorker(this, httpClient));
        }
    }

    @Transactional
    public void fetchEvents() {
        List<EventMessage> needSend = eventMessageRepository.findByIsSent(false);
        addAll(needSend);
    }

    public void addAll(List<EventMessage> eventMessages) {
        eventOutbox.addAll(eventMessages);
    }

    public EventMessage take() throws InterruptedException {
        return eventOutbox.take();
    }

    public void markAsProcessed(EventMessage message) {
        message.setSent(true);
        eventMessageRepository.save(message);
    }

    public boolean isEmpty() {
        return eventOutbox.isEmpty();
    }

    public int size() {
        return eventOutbox.size();
    }

}
