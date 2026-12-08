package com.example.pyro_cryo.dto.response;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record MerchantRegisterResponse(String status, String webhookSecret) { }
