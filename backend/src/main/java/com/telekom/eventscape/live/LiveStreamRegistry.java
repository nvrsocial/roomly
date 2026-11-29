package com.telekom.eventscape.live;

import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

@Service
public class LiveStreamRegistry {
    private final Map<String, List<SseEmitter>> emittersByEvent = new ConcurrentHashMap<>();

    public SseEmitter subscribe(String eventId) {
        SseEmitter emitter = new SseEmitter(0L);
        emittersByEvent.computeIfAbsent(eventId, k -> new CopyOnWriteArrayList<>()).add(emitter);
        emitter.onCompletion(() -> remove(eventId, emitter));
        emitter.onTimeout(() -> remove(eventId, emitter));
        emitter.onError(e -> remove(eventId, emitter));
        send(emitter, Map.of(
                "type", "snapshot",
                "eventId", eventId,
                "timestamp", Instant.now().toString()
        ));
        return emitter;
    }

    public void broadcast(String eventId, String type, Object data) {
        List<SseEmitter> list = emittersByEvent.getOrDefault(eventId, List.of());
        Map<String, Object> payload = Map.of(
                "type", type,
                "eventId", eventId,
                "timestamp", Instant.now().toString(),
                "data", data == null ? Map.of() : data
        );
        for (SseEmitter emitter : list) {
            if (!send(emitter, payload)) {
                remove(eventId, emitter);
            }
        }
    }

    private boolean send(SseEmitter emitter, Object payload) {
        try {
            emitter.send(SseEmitter.event().data(payload));
            return true;
        } catch (IOException ex) {
            return false;
        }
    }

    private void remove(String eventId, SseEmitter emitter) {
        List<SseEmitter> list = emittersByEvent.get(eventId);
        if (list != null) {
            list.remove(emitter);
        }
    }
}
