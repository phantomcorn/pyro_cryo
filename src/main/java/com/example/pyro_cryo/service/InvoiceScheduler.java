package com.example.pyro_cryo.service;
import com.example.pyro_cryo.utils.Web3jClient;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.web3j.protocol.Web3j;

import java.io.IOException;

@Component
@ConditionalOnProperty(name = "app.scheduling.enabled", havingValue = "true")
public class InvoiceScheduler {

    @Autowired
    InvoiceService invoiceService;

    @Autowired
    Web3j web3j;

    @Scheduled(fixedDelay = 30000)
    public boolean run() throws IOException {
        return invoiceService.expireInvoice(Web3jClient.getTimestamp(web3j));
    }
}
