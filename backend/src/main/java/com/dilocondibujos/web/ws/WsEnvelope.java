package com.dilocondibujos.web.ws;

public record WsEnvelope(
        String type,
        Object payload
) {
}
