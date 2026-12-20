package com.dilocondibujos.web.rest;

import com.dilocondibujos.domain.NetworkInfo;
import com.dilocondibujos.service.NetworkInfoService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/system")
public class SystemController {

    private final NetworkInfoService networkInfoService;

    public SystemController(NetworkInfoService networkInfoService) {
        this.networkInfoService = networkInfoService;
    }

    @GetMapping("/network")
    public NetworkInfo getNetworkInfo() {
        return networkInfoService.getNetworkInfo();
    }
}
