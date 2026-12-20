import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { HomePage } from './pages/host/HomePage';
import { HostRoomPage } from './pages/host/HostRoomPage';
import { JoinPage } from './pages/mobile/JoinPage';
import { PlayerGamePage } from './pages/mobile/PlayerGamePage';

export function App() {
  return (
    <BrowserRouter basename="/sayItWithDrawings">
      {/* Global SVG Filters for genuine hand-painted brushstroke borders */}
      <svg
        aria-hidden="true"
        width="0"
        height="0"
        className="pointer-events-none fixed h-0 w-0 overflow-hidden"
      >
        <defs>
          <filter id="brush-edge" x="-8%" y="-8%" width="116%" height="116%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.032"
              numOctaves="3"
              seed="7"
              result="noise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="noise"
              scale="4.6"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
          <filter id="brush-edge-sm" x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.048"
              numOctaves="2"
              seed="11"
              result="noise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="noise"
              scale="2.9"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>

      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/host/:roomCode" element={<HostRoomPage />} />
        <Route path="/join/:roomCode" element={<JoinPage />} />
        <Route path="/play/:roomCode" element={<PlayerGamePage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
