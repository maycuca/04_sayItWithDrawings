package com.dilocondibujos.domain;

public record NetworkInfo(
        String detectedIp,
        String suggestedJoinBaseUrl
) {
}
