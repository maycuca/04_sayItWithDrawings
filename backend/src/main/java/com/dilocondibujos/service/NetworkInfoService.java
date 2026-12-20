package com.dilocondibujos.service;

import com.dilocondibujos.config.AppProperties;
import com.dilocondibujos.domain.AppSettings;
import com.dilocondibujos.domain.NetworkInfo;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.SocketException;
import java.util.Comparator;
import java.util.Enumeration;
import java.util.List;
import java.util.Locale;
import java.util.ArrayList;

@Service
public class NetworkInfoService {

    private static final Logger log = LoggerFactory.getLogger(NetworkInfoService.class);
    private static final List<String> VIRTUAL_PREFIXES = List.of(
            "lo", "utun", "awdl", "llw", "docker", "vbox", "vmnet", "bridge", "tun", "tap"
    );

    private final SettingsService settingsService;
    private final AppProperties appProperties;

    public NetworkInfoService(SettingsService settingsService, AppProperties appProperties) {
        this.settingsService = settingsService;
        this.appProperties = appProperties;
    }

    public NetworkInfo getNetworkInfo() {
        String detectedIp = detectLocalIpv4Address();
        AppSettings settings = settingsService.getSettings();
        String suggestedUrl = (settings.customBaseUrl() != null && !settings.customBaseUrl().isBlank())
                ? settings.customBaseUrl()
                : "http://" + detectedIp + ":" + appProperties.frontend().port();
        return new NetworkInfo(detectedIp, suggestedUrl);
    }

    public String detectLocalIpv4Address() {
        List<CandidateAddress> candidates = new ArrayList<>();
        try {
            Enumeration<NetworkInterface> interfaces = NetworkInterface.getNetworkInterfaces();
            while (interfaces != null && interfaces.hasMoreElements()) {
                NetworkInterface nif = interfaces.nextElement();
                if (!nif.isUp() || nif.isLoopback() || nif.isVirtual() || nif.isPointToPoint()) {
                    continue;
                }
                String name = nif.getName().toLowerCase(Locale.ROOT);
                boolean looksVirtual = VIRTUAL_PREFIXES.stream().anyMatch(name::startsWith);

                Enumeration<InetAddress> addresses = nif.getInetAddresses();
                while (addresses.hasMoreElements()) {
                    InetAddress addr = addresses.nextElement();
                    if (addr instanceof Inet4Address ipv4 && !ipv4.isLoopbackAddress() && !ipv4.isLinkLocalAddress()) {
                        String hostAddr = ipv4.getHostAddress();
                        int priority = computePriority(hostAddr, ipv4.isSiteLocalAddress(), looksVirtual);
                        candidates.add(new CandidateAddress(hostAddr, priority));
                    }
                }
            }
        } catch (SocketException ex) {
            log.warn("Could not enumerate network interfaces; falling back to 127.0.0.1", ex);
        }

        return candidates.stream()
                .min(Comparator.comparingInt(CandidateAddress::priority))
                .map(CandidateAddress::ip)
                .orElse("127.0.0.1");
    }

    private int computePriority(String ip, boolean siteLocal, boolean looksVirtual) {
        int base;
        if (ip.startsWith("192.168.")) {
            base = 1;
        } else if (ip.startsWith("10.")) {
            base = 2;
        } else if (siteLocal) {
            base = 3;
        } else {
            base = 4;
        }
        return looksVirtual ? base + 10 : base;
    }

    private record CandidateAddress(String ip, int priority) {
    }
}
