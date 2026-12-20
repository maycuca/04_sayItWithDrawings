package com.dilocondibujos.web.rest;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * Forwards React Router SPA client paths (inside context-path /sayItWithDrawings)
 * to index.html when the frontend production bundle is served embedded from Spring Boot.
 */
@Controller
public class SpaForwardController {

    @GetMapping({
            "/",
            "/host/{roomCode}",
            "/join/{roomCode}",
            "/play/{roomCode}"
    })
    public String forwardSpaRoutes() {
        return "forward:/index.html";
    }
}
