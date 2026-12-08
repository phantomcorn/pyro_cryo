package com.example.pyro_cryo.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.web3j.crypto.Credentials;
import org.web3j.protocol.Web3j;
import org.web3j.protocol.http.HttpService;
import org.web3j.protocol.websocket.WebSocketClient;
import org.web3j.protocol.websocket.WebSocketService;

import java.net.ConnectException;
import java.net.URI;
import java.net.URISyntaxException;

@Configuration
public class Web3Config {

    @Bean
    public Credentials myCredentials(@Value("${sepolia.private-key}") String privateKey) {
        return Credentials.create(privateKey);
    }

    @Bean
    public Web3j web3j(@Value("${rpc.endpoint-url}") String url) {
        return Web3j.build(new HttpService(url));
    }

    @Bean
    @Profile("!test")
    public WebSocketService webSocketService(@Value("${rpc.endpoint-url}") String url) throws URISyntaxException, ConnectException {
        WebSocketService webSocketService = new WebSocketService(new WebSocketClient(new URI(url.replaceFirst("^http", "ws"))), false);
        webSocketService.connect();
        return webSocketService;
    }
}
