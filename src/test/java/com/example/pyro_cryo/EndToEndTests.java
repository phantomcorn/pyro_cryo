package com.example.pyro_cryo;

import com.example.pyro_cryo.config.filter.JwtFilter;
import com.example.pyro_cryo.dto.request.MerchantCreateRequest;
import com.example.pyro_cryo.dto.request.PayRequest;
import com.example.pyro_cryo.repository.MerchantRepository;
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import org.web3j.protocol.Web3j;
import org.web3j.protocol.core.DefaultBlockParameterName;
import org.web3j.protocol.core.Request;
import org.web3j.protocol.core.methods.response.EthBlock;
import org.web3j.utils.Numeric;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.math.BigInteger;
import java.util.List;

import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@Transactional
@ActiveProfiles("test")
@Import(TestSecurityConfig.class)
public class EndToEndTests {

    @Autowired
    MockMvc mockMvc;

    @Autowired
    JsonMapper json;

    @Autowired
    MerchantRepository merchantRepository;

    @MockitoSpyBean
    Web3j web3j;

    Authentication authUser;

    @BeforeEach
    public void getAuthUser() throws IOException {
        EthBlock.Block block = new EthBlock.Block();
        block.setTimestamp(Numeric.encodeQuantity(BigInteger.valueOf(1_700_000_000L)));
        EthBlock ethBlock = new EthBlock();
        ethBlock.setResult(block);
        Request request = mock(Request.class);
        when(request.send()).thenReturn(ethBlock);
        doReturn(request).when(web3j).ethGetBlockByNumber(DefaultBlockParameterName.LATEST, false);

        authUser = new UsernamePasswordAuthenticationToken(
                merchantRepository.findByUsername("user1"),                                          // principal: your Merchant (it implements UserDetails)
                null,                                              // credentials: not needed once authenticated
                List.of(JwtFilter.GRANTED_ROLE)  // authorities the endpoint requires
        );
    }


    @Test
    public void generateInvoiceReturnsCheckoutLink() throws Exception {
        PayRequest request = new PayRequest(
                BigInteger.valueOf(1000000),
                "0x207F6986e453D5AEcaDa283E252fb78946E38A37",
                "0x1c7d4b196cb0c7b01d743fbc6116a902379c7238"
        );

        mockMvc.perform(
                    post("/api/checkout")
                            .with(authentication(authUser))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json.writeValueAsString(request))
                ).andExpect(
                    status().isOk()
                );
    }

    @Test
    public void createMerchantReturnsSuccess() throws Exception {

        MerchantCreateRequest request = new MerchantCreateRequest(
                "user1",
                "11111",
                "Google",
                "0x207F6986e453D5AEcaDa283E252fb78946E38A37",
                "www.google.com",
                "www.google.com/confirm/{invoiceId}"
        );
        mockMvc.perform(
                    post("/api/merchant/register")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json.writeValueAsString(request))
                ).andExpect(
                        status().isOk()
                );
    }

    @Test
    public void duplicateMerchantReturns200() throws Exception {

        String user = "user1";

        Assertions.assertEquals(1, merchantRepository.findAll().size());
        Assertions.assertTrue(merchantRepository.existsById(user));

        MerchantCreateRequest request = new MerchantCreateRequest(
                "user1",
                "11111",
                "Google",
                "0x1111111111111111111111111111111111111111",
                "www.google.com",
                "www.google.com/confirm/{invoiceId}"
        );

        mockMvc.perform(
                post("/api/merchant/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(request))
        ).andExpect(
                status().isOk()
        );

        Assertions.assertEquals(1, merchantRepository.findAll().size());

    }

}
