package com.example.pyro_cryo.controller;

import com.example.pyro_cryo.dto.InvoiceDto;
import com.example.pyro_cryo.dto.PayRequestDto;
import com.example.pyro_cryo.dto.request.PayRequest;
import com.example.pyro_cryo.dto.response.PayResponse;
import com.example.pyro_cryo.entity.Merchant;
import com.example.pyro_cryo.entity.Status;
import com.example.pyro_cryo.service.InvoiceService;
import com.example.pyro_cryo.utils.Web3jClient;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.stereotype.Controller;
import org.springframework.ui.Model;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Optional;

@Controller
public class InvoiceController {

    public record MessageView(String invoiceId, String hashId, String tokenAddress, String amount, String merchantAddress){};
    public record DomainView(String name, String version, String chainId, String verifyingContract){};

    @Autowired
    InvoiceService invoiceService;

    @PostMapping("/api/checkout")
    public ResponseEntity<PayResponse> pay(@RequestBody PayRequest request, @AuthenticationPrincipal Merchant merchant) throws IOException {

        PayRequestDto dto = PayRequestDto.builder()
                .amount(request.getAmount())
                .merchantAddress(request.getMerchantAddress())
                .tokenAddress(request.getTokenAddress())
                .merchant(merchant)
                .build();


        PayResponse resp = invoiceService.createInvoice(dto);
        return ResponseEntity.ok(resp);
    }

    @GetMapping("/checkout/{invoiceId}")
    public String renderCheckoutPage(Model model, @PathVariable String invoiceId) {

        Optional<InvoiceDto> invoiceObj = invoiceService.getInvoiceDetails(invoiceId);
        if (invoiceObj.isPresent()) {
            InvoiceDto invoiceDto = invoiceObj.get();

            model.addAttribute("domain", new DomainView(
                    invoiceDto.name(),
                    invoiceDto.version(),
                    invoiceDto.chainId().toString(),
                    Web3jClient.CONTRACT_ADDRESS
            ));

            model.addAttribute("message", new MessageView(
                    invoiceDto.id(),
                    invoiceDto.hashId(),
                    invoiceDto.tokenAddress(),
                    invoiceDto.amount().toString(),
                    invoiceDto.merchantAddress()
            ));

            model.addAttribute("voucher", invoiceDto.signature());
            model.addAttribute("deadline", invoiceDto.deadline());

            String returnUrl = returnUrl(invoiceDto);
            model.addAttribute("returnUrl", returnUrl);
            model.addAttribute("returnOrigin", origin(returnUrl));
            model.addAttribute("processed", invoiceDto.status() != Status.NOT_PAID);
        }

        return "index.html"; //src/main/resources/templates/index.html (Thymeleaf default path)
    }

    private String returnUrl(InvoiceDto invoice) {
        String url = invoice.merchantDto().returnUrl();
        if (url == null) {
            return null;
        }
        url = url.replace("{invoiceId}", URLEncoder.encode(invoice.hashId(), StandardCharsets.UTF_8));
        return url.startsWith("https://") || url.startsWith("http://") ? url : null;
    }

    private String origin(String url) {
        if (url == null) {
            return null;
        }
        try {
            URI uri = URI.create(url);
            return uri.getScheme() + "://" + uri.getAuthority();
        } catch (IllegalArgumentException e) {
            return null;
        }
    }
}
