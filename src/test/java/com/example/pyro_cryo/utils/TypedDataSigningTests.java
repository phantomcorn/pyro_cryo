package com.example.pyro_cryo.utils;

import com.example.pyro_cryo.dto.PayRequestDto;
import com.example.pyro_cryo.utils.dto.NewSignatureDto;
import io.vertx.core.json.JsonObject;
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.web3j.crypto.Credentials;
import org.web3j.protocol.Web3j;
import org.web3j.protocol.core.DefaultBlockParameterName;
import org.web3j.protocol.core.Request;
import org.web3j.protocol.core.methods.response.EthBlock;
import org.web3j.utils.Numeric;

import java.io.IOException;
import java.math.BigInteger;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

public class TypedDataSigningTests {

    private static final long CHAIN_NOW = 1_700_000_000L;

    private Web3j web3j;
    private Credentials credentials;

    @BeforeEach
    public void setUp() throws IOException {
        web3j = mock(Web3j.class);
        credentials = Credentials.create("0x" + "1".repeat(64));

        EthBlock.Block block = new EthBlock.Block();
        block.setTimestamp(Numeric.encodeQuantity(BigInteger.valueOf(CHAIN_NOW)));
        EthBlock ethBlock = new EthBlock();
        ethBlock.setResult(block);

        Request request = mock(Request.class);
        when(request.send()).thenReturn(ethBlock);
        doReturn(request).when(web3j).ethGetBlockByNumber(any(DefaultBlockParameterName.class), org.mockito.ArgumentMatchers.eq(false));
    }

    @Test
    public void templateIsLoadedFromTheClasspathNotTheWorkingDirectory() throws IOException {
        JsonObject template = new JsonObject(Web3jClient.typedDataTemplate());

        Assertions.assertEquals("Invoice", template.getString("primaryType"));
        Assertions.assertNotNull(template.getJsonObject("domain"));
        Assertions.assertNotNull(template.getJsonObject("message"));
    }

    @Test
    public void signReturnsA65ByteSignatureAndDeadlineFiveMinutesAfterTheLatestBlock() throws IOException {
        PayRequestDto dto = PayRequestDto.builder()
                .hashId("0x" + "ab".repeat(32))
                .tokenAddress("0x" + "22".repeat(20))
                .merchantAddress("0x" + "33".repeat(20))
                .amount(BigInteger.valueOf(1_000_000))
                .build();

        NewSignatureDto signed = Web3jClient.signTypedMesssge(web3j, credentials, dto);

        Assertions.assertEquals(65, Numeric.hexStringToByteArray(signed.signature()).length);
        Assertions.assertEquals(BigInteger.valueOf(CHAIN_NOW + 300), signed.deadline());
    }

    @Test
    public void signingTheSameInvoiceTwiceGivesTheSameSignature() throws IOException {
        PayRequestDto dto = PayRequestDto.builder()
                .hashId("0x" + "cd".repeat(32))
                .tokenAddress("0x" + "22".repeat(20))
                .merchantAddress("0x" + "33".repeat(20))
                .amount(BigInteger.TEN)
                .build();

        NewSignatureDto first = Web3jClient.signTypedMesssge(web3j, credentials, dto);
        NewSignatureDto second = Web3jClient.signTypedMesssge(web3j, credentials, dto);

        Assertions.assertEquals(first.signature(), second.signature());
    }
}
