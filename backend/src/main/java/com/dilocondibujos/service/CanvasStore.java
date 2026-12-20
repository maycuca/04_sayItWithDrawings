package com.dilocondibujos.service;

import com.dilocondibujos.domain.Point;
import com.dilocondibujos.domain.Stroke;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class CanvasStore {

    private static final int MAX_STROKES_PER_TURN = 2_000;
    private static final int MAX_POINTS_PER_STROKE = 10_000;

    private final Map<String, List<MutableStroke>> roomStrokes = new ConcurrentHashMap<>();

    public void startStroke(String roomCode, String strokeId, String color, double size, boolean isEraser, Point point) {
        if (strokeId == null || strokeId.isBlank() || point == null) {
            return;
        }
        List<MutableStroke> strokes = roomStrokes.computeIfAbsent(roomCode, k -> new ArrayList<>());
        synchronized (strokes) {
            if (strokes.size() >= MAX_STROKES_PER_TURN) {
                return;
            }
            List<Point> points = new ArrayList<>();
            points.add(point.clamped());
            strokes.add(new MutableStroke(strokeId, color, size, isEraser, points));
        }
    }

    public void appendPoints(String roomCode, String strokeId, List<Point> points) {
        if (strokeId == null || strokeId.isBlank() || points == null || points.isEmpty()) {
            return;
        }
        List<MutableStroke> strokes = roomStrokes.get(roomCode);
        if (strokes == null) {
            return;
        }
        synchronized (strokes) {
            for (int i = strokes.size() - 1; i >= 0; i--) {
                MutableStroke stroke = strokes.get(i);
                if (stroke.strokeId.equals(strokeId)) {
                    for (Point pt : points) {
                        if (pt != null && stroke.points.size() < MAX_POINTS_PER_STROKE) {
                            stroke.points.add(pt.clamped());
                        }
                    }
                    return;
                }
            }
        }
    }

    public void endStroke(String roomCode, String strokeId) {
        if (strokeId == null || strokeId.isBlank()) {
            return;
        }
        List<MutableStroke> strokes = roomStrokes.get(roomCode);
        if (strokes == null) {
            return;
        }
        synchronized (strokes) {
            for (int i = strokes.size() - 1; i >= 0; i--) {
                MutableStroke stroke = strokes.get(i);
                if (stroke.strokeId.equals(strokeId)) {
                    stroke.ended = true;
                    return;
                }
            }
        }
    }

    public List<Stroke> undoLastStroke(String roomCode) {
        List<MutableStroke> strokes = roomStrokes.computeIfAbsent(roomCode, k -> new ArrayList<>());
        synchronized (strokes) {
            if (!strokes.isEmpty()) {
                strokes.remove(strokes.size() - 1);
            }
            return snapshotLocked(strokes);
        }
    }

    public void clear(String roomCode) {
        List<MutableStroke> strokes = roomStrokes.get(roomCode);
        if (strokes != null) {
            synchronized (strokes) {
                strokes.clear();
            }
        }
    }

    public List<Stroke> getStrokes(String roomCode) {
        List<MutableStroke> strokes = roomStrokes.get(roomCode);
        if (strokes == null) {
            return List.of();
        }
        synchronized (strokes) {
            return snapshotLocked(strokes);
        }
    }

    private List<Stroke> snapshotLocked(List<MutableStroke> strokes) {
        List<Stroke> copy = new ArrayList<>(strokes.size());
        for (MutableStroke s : strokes) {
            copy.add(new Stroke(s.strokeId, s.color, s.size, s.isEraser, List.copyOf(s.points)));
        }
        return List.copyOf(copy);
    }

    private static final class MutableStroke {
        final String strokeId;
        final String color;
        final double size;
        final boolean isEraser;
        final List<Point> points;
        boolean ended;

        MutableStroke(String strokeId, String color, double size, boolean isEraser, List<Point> points) {
            this.strokeId = strokeId;
            this.color = color;
            this.size = size;
            this.isEraser = isEraser;
            this.points = points;
            this.ended = false;
        }
    }
}
