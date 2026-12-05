package com.example.pyro_cryo.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

@Configuration
@EnableAsync
public class ExecutorConfig {

    @Bean(destroyMethod = "shutdown")
    public ThreadPoolTaskExecutor initThreadPool(@Value("${webhook.workers.count}") int noOfWorker) {
        ThreadPoolTaskExecutor ex = new ThreadPoolTaskExecutor();
        ex.setCorePoolSize(noOfWorker);
        ex.setMaxPoolSize(noOfWorker);                     // core = max → fixed size
        ex.setQueueCapacity(1000);                // bounded: avoids unlimited memory growth
        ex.setThreadNamePrefix("webhook-");
        ex.setWaitForTasksToCompleteOnShutdown(true);
        ex.setAwaitTerminationSeconds(5);
        ex.setWaitForTasksToCompleteOnShutdown(false);   // shutdownNow → interrupts take(
        ex.initialize();
        return ex;
    }

}
