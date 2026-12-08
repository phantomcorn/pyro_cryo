package com.example.pyro_cryo.controller;

import com.example.pyro_cryo.dto.MerchantCreateDto;
import com.example.pyro_cryo.dto.MerchantDto;
import com.example.pyro_cryo.dto.MerchantLoginDto;
import com.example.pyro_cryo.dto.request.MerchantCreateRequest;
import com.example.pyro_cryo.dto.request.MerchantLoginRequest;
import com.example.pyro_cryo.dto.response.MerchantRegisterResponse;
import com.example.pyro_cryo.service.MerchantService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;

@Controller
public class MerchantController {

    @Autowired
    MerchantService merchantService;

    @PostMapping("/api/merchant/register")
    public ResponseEntity<MerchantRegisterResponse> registerMerchant(@RequestBody MerchantCreateRequest merchantCreateRequest) {

        MerchantCreateDto merchantCreateDto = MerchantCreateDto
                .builder()
                .username(merchantCreateRequest.getUsername())
                .password(merchantCreateRequest.getPassword())
                .name(merchantCreateRequest.getName())
                .merchantAddress(merchantCreateRequest.getMerchantAddress())
                .uri(merchantCreateRequest.getUri())
                .returnUrl(merchantCreateRequest.getReturnUrl())
                .build();

        MerchantDto merchantDto = merchantService.create(merchantCreateDto);
        if (merchantDto.address() == null) {
            return ResponseEntity.ok(new MerchantRegisterResponse("Duplicate entry", null));
        }

        return ResponseEntity.ok(new MerchantRegisterResponse("Success", merchantDto.secretKey()));

    }

    @PostMapping("/api/merchant/login")
    public ResponseEntity login(@RequestBody MerchantLoginRequest request) {

        MerchantLoginDto dto = MerchantLoginDto.builder()
                .username(request.getUsername())
                .password(request.getPassword())
                .build();
        MerchantLoginDto dtoWithToken = merchantService.authenticate(dto);
        if (dtoWithToken == null) {
            return ResponseEntity.status(401).body("Incorrect credentials");
        }

        ResponseCookie accessCookie = ResponseCookie.from("access_token", dtoWithToken.getAccessToken())
                .httpOnly(true)
                .path("/")
                .build();

        ResponseCookie refreshCookie = ResponseCookie.from("refresh_token", dtoWithToken.getRefreshToken())
                .httpOnly(true)
                .path("/")
                .build();

        return ResponseEntity.ok()
                .header(HttpHeaders.SET_COOKIE, accessCookie.toString(), refreshCookie.toString())
                .body("Success");

    }
}
