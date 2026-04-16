import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { getReview, isTerminalStatus } from "./api";
import type { Review } from "./types";

const WS_PATH = "/socket.io";

export function useReviewSocket(
  reviewId: string | null,
  subscribeToken: string | null
) {
  const [review, setReview] = useState<Review | null>(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const pollRef = useRef<number | null>(null);

  useEffect(() => {
    if (!reviewId || !subscribeToken) {
      setReview(null);
      return;
    }

    const url = typeof window !== "undefined" ? window.location.origin : "";
    const socket = io(url, {
      path: WS_PATH,
      transports: ["websocket", "polling"],
      autoConnect: true,
    });
    socketRef.current = socket;

    socket.on("connect", () => {
      setSocketConnected(true);
      socket.emit("subscribe", { reviewId, token: subscribeToken });
    });

    socket.on("disconnect", () => setSocketConnected(false));

    socket.on("review:update", (payload: Partial<Review> & { reviewId?: string }) => {
      setReview((prev: Review | null) => {
        const rid = payload.reviewId ?? prev?._id ?? reviewId;
        if (!prev) {
          return {
            _id: rid,
            code: "",
            language: "javascript",
            sourceType: "snippet",
            status: payload.status ?? "pending",
            stage: payload.stage ?? "queued",
            result: payload.result ?? undefined,
            reportMarkdown: payload.reportMarkdown ?? payload.result ?? undefined,
            error: payload.error ?? undefined,
            repoMeta: payload.repoMeta ?? undefined,
            ingestion: payload.ingestion ?? undefined,
            findings: payload.findings ?? [],
            metrics: payload.metrics ?? undefined,
          };
        }
        return {
          ...prev,
          status: payload.status ?? prev.status,
          stage: payload.stage ?? prev.stage,
          result: payload.result !== undefined ? payload.result : prev.result,
          reportMarkdown:
            payload.reportMarkdown !== undefined
              ? payload.reportMarkdown
              : payload.result !== undefined
                ? payload.result
                : prev.reportMarkdown,
          error: payload.error !== undefined ? payload.error : prev.error,
          repoMeta: payload.repoMeta ?? prev.repoMeta,
          ingestion: payload.ingestion ?? prev.ingestion,
          findings: payload.findings ?? prev.findings,
          metrics: payload.metrics ?? prev.metrics,
        };
      });
    });

    socket.on("error", (err: { message?: string }) => {
      console.warn("Socket error:", err?.message);
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
      setSocketConnected(false);
    };
  }, [reviewId, subscribeToken]);

  useEffect(() => {
    if (!reviewId) {
      setReview(null);
      return;
    }
    const currentReviewId = reviewId;

    let cancelled = false;

    async function poll() {
      try {
        const r = await getReview(currentReviewId);
        if (!cancelled) {
          setReview((prev: Review | null) => (prev ? { ...prev, ...r } : r));
        }
      } catch {
        /* ignore */
      }
    }

    void poll();
    pollRef.current = window.setInterval(() => {
      void poll();
    }, 2000);

    return () => {
      cancelled = true;
      if (pollRef.current !== null) clearInterval(pollRef.current);
    };
  }, [reviewId]);

  useEffect(() => {
    if (review && isTerminalStatus(review.status) && pollRef.current !== null) {
      clearInterval(pollRef.current);
      pollRef.current = null;
    }
  }, [review]);

  return { review, socketConnected };
}
