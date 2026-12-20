package com.dilocondibujos.domain;

public sealed interface ClientIdentity permits ClientIdentity.HostIdentity, ClientIdentity.PlayerIdentity {

    String roomCode();

    ClientRole role();

    record HostIdentity(String roomCode) implements ClientIdentity {
        @Override
        public ClientRole role() {
            return ClientRole.HOST;
        }
    }

    record PlayerIdentity(String roomCode, String playerId, String playerName, Team team) implements ClientIdentity {
        @Override
        public ClientRole role() {
            return ClientRole.PLAYER;
        }
    }
}
