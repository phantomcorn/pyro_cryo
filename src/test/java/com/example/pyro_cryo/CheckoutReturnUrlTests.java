package com.example.pyro_cryo;

import com.example.pyro_cryo.entity.Merchant;
import com.example.pyro_cryo.repository.MerchantRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ActiveProfiles("test")
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestSecurityConfig.class)
@Transactional
public class CheckoutReturnUrlTests {

    static final String NOT_PAID = "eeed045bdfccb92acda79f2d11af98124a8506a7a3300f13b869eaf0ede0e9b0";
    static final String DETECTED = "e285fbc3018ed2aded18af5940c437d352f0c8235c5449e2473588cf11a5cc08";
    static final String REORG = "6ecb18f2c7a57f89f942414028ffd2a4aef7528e242d34bbece14c6e77a52186";
    static final String CONFIRMED = "f933631c3fae26d8eec0f0317f770095071dabb50ce4ea8e7ccafdd976ba187f";

    @Autowired
    MockMvc mockMvc;

    @Autowired
    MerchantRepository merchantRepository;

    void returnUrl(String url) {
        Merchant merchant = merchantRepository.findById("user1").orElseThrow();
        merchant.setReturnUrl(url);
        merchantRepository.saveAndFlush(merchant);
    }

    @Test
    void unpaidInvoiceRendersPayPageAsNotProcessed() throws Exception {
        mockMvc.perform(get("/checkout/" + NOT_PAID))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("const processed = false")));
    }

    @Test
    void detectedInvoiceIsMarkedProcessed() throws Exception {
        mockMvc.perform(get("/checkout/" + DETECTED))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("const processed = true")));
    }

    @Test
    void confirmedAndReorgInvoicesAreMarkedProcessed() throws Exception {
        for (String hashId : new String[]{CONFIRMED, REORG}) {
            mockMvc.perform(get("/checkout/" + hashId))
                    .andExpect(content().string(containsString("const processed = true")));
        }
    }

    @Test
    void returnUrlHasInvoiceIdFilledInAndOriginIsDerivedFromIt() throws Exception {
        returnUrl("https://shop.example/order/{invoiceId}");
        mockMvc.perform(get("/checkout/" + DETECTED))
                .andExpect(content().string(containsString("https:\\/\\/shop.example\\/order\\/" + DETECTED)))
                .andExpect(content().string(containsString("const returnOrigin = \"https:\\/\\/shop.example\"")))
                .andExpect(content().string(not(containsString("{invoiceId}"))));
    }

    @Test
    void nonHttpReturnUrlIsNeverRendered() throws Exception {
        returnUrl("javascript:alert(1)");
        mockMvc.perform(get("/checkout/" + DETECTED))
                .andExpect(content().string(not(containsString("javascript:"))))
                .andExpect(content().string(containsString("const returnUrl = null")));
    }
}
