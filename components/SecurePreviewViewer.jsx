"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { Eye, EyeOff, Lock, AlertCircle, RotateCcw, Loader2 } from "lucide-react";

export default function SecurePreviewViewer({ noteId, noteTitle }) {
  const containerRef = useRef(null);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [errorMsg, setErrorMsg] = useState("");
  const [pageCount, setPageCount] = useState(0);
  const [isObscured, setIsObscured] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  const renderPreview = useCallback(async () => {
    if (!noteId || !containerRef.current) return;

    setStatus("loading");
    setErrorMsg("");
    containerRef.current.innerHTML = "";

    let cancelled = false;

    try {
      const response = await fetch(`/api/notes/${noteId}/preview`, {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Preview is currently unavailable.");
      }

      const arrayBuffer = await response.arrayBuffer();
      if (cancelled) return;

      const pdfjsLib = await import("pdfjs-dist");
      pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
        "pdfjs-dist/build/pdf.worker.min.mjs",
        import.meta.url
      ).toString();

      const loadingTask = pdfjsLib.getDocument({
        data: new Uint8Array(arrayBuffer),
        disableAutoFetch: true,
        disableStream: true,
      });

      const pdf = await loadingTask.promise;
      if (cancelled || !containerRef.current) return;

      const pagesToRender = Math.min(pdf.numPages, 3);
      setPageCount(pagesToRender);

      const containerWidth = Math.max(
        280,
        Math.min(containerRef.current.clientWidth || 760, 860)
      );
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

      for (let pageNum = 1; pageNum <= pagesToRender; pageNum++) {
        if (cancelled || !containerRef.current) return;

        const page = await pdf.getPage(pageNum);
        const unscaledViewport = page.getViewport({ scale: 1 });
        const scale = containerWidth / unscaledViewport.width;
        const viewport = page.getViewport({ scale });

        const wrapper = document.createElement("div");
        wrapper.className =
          "relative overflow-hidden rounded-xl border border-white/10 bg-white shadow-xl";

        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d", { alpha: false });

        canvas.width = Math.floor(viewport.width * pixelRatio);
        canvas.height = Math.floor(viewport.height * pixelRatio);
        canvas.style.width = "100%";
        canvas.style.height = "auto";
        canvas.style.display = "block";
        canvas.setAttribute("aria-label", `${noteTitle || "Note"} preview page ${pageNum}`);

        const badge = document.createElement("div");
        badge.className =
          "pointer-events-none absolute bottom-3 right-3 rounded-md bg-slate-950/80 px-2.5 py-1 text-[11px] font-medium text-slate-200 backdrop-blur-sm";
        badge.textContent = `Preview Page ${pageNum} of ${pagesToRender}`;

        const watermark = document.createElement("div");
        watermark.className =
          "pointer-events-none absolute inset-0 flex items-center justify-center select-none";
        watermark.innerHTML =
          '<span style="transform: rotate(-28deg);" class="text-sm sm:text-lg font-bold tracking-widest uppercase text-slate-900/15">SAMPLE PREVIEW • ACADEMY.CODEDAZZLES.APP</span>';

        wrapper.appendChild(canvas);
        wrapper.appendChild(watermark);
        wrapper.appendChild(badge);
        containerRef.current.appendChild(wrapper);

        await page.render({
          canvasContext: context,
          viewport,
          transform:
            pixelRatio !== 1 ? [pixelRatio, 0, 0, pixelRatio, 0, 0] : undefined,
        }).promise;
      }

      if (!cancelled) {
        setStatus("ready");
      }
    } catch (err) {
      if (!cancelled) {
        setStatus("error");
        setErrorMsg(err?.message || "Could not load preview.");
      }
    }

    return () => {
      cancelled = true;
    };
  }, [noteId, noteTitle]);

  useEffect(() => {
    let cleanupFn;
    renderPreview().then((fn) => {
      cleanupFn = fn;
    });
    return () => {
      if (typeof cleanupFn === "function") cleanupFn();
    };
  }, [renderPreview, retryKey]);

  // Blur canvas on tab switch, window blur, or snipping tool trigger
  useEffect(() => {
    function handleVisibility() {
      if (document.hidden) {
        setIsObscured(true);
      }
    }

    function handleWindowBlur() {
      setIsObscured(true);
    }

    function handleWindowFocus() {
      setIsObscured(false);
    }

    function handleKeyDown(e) {
      const key = e.key?.toLowerCase();
      const ctrlOrMeta = e.ctrlKey || e.metaKey;

      if (
        e.key === "PrintScreen" ||
        e.key === "F12" ||
        (ctrlOrMeta && ["c", "s", "p", "u", "a"].includes(key)) ||
        (ctrlOrMeta && e.shiftKey && ["i", "j", "c", "s"].includes(key))
      ) {
        e.preventDefault();
        setIsObscured(true);
      }
    }

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("blur", handleWindowBlur);
    window.addEventListener("focus", handleWindowFocus);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("blur", handleWindowBlur);
      window.removeEventListener("focus", handleWindowFocus);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  return (
    <section
      onContextMenu={(e) => e.preventDefault()}
      onDragStart={(e) => e.preventDefault()}
      className="select-none rounded-2xl border border-white/10 bg-slate-900/70 p-4 sm:p-6"
    >
      {/* Header Bar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-400">
            <Eye className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-white sm:text-base">
              Protected Sample Preview
            </h2>
            <p className="text-xs text-slate-400">
              {status === "ready"
                ? `Showing ${pageCount} sample ${pageCount === 1 ? "page" : "pages"} • Purchase to unlock full watermarked PDF`
                : "Read-only protected canvas preview"}
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-300">
          <Lock className="h-3 w-3" />
          Copy & Download Protected
        </span>
      </div>

      {/* Viewer Body */}
      <div className="relative min-h-[340px]">
        {status === "loading" && (
          <div className="flex min-h-[340px] flex-col items-center justify-center gap-3 rounded-xl border border-white/10 bg-slate-950/60 p-8 text-center">
            <Loader2 className="h-7 w-7 animate-spin text-indigo-400" />
            <p className="text-sm font-medium text-slate-300">
              Rendering protected preview pages...
            </p>
          </div>
        )}

        {status === "error" && (
          <div className="flex min-h-[300px] flex-col items-center justify-center gap-3 rounded-xl border border-rose-500/20 bg-rose-500/5 p-8 text-center">
            <AlertCircle className="h-7 w-7 text-rose-400" />
            <p className="text-sm text-rose-200">{errorMsg}</p>
            <button
              type="button"
              onClick={() => setRetryKey((k) => k + 1)}
              className="mt-1 inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/10"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Retry Preview
            </button>
          </div>
        )}

        {/* Canvas Container */}
        <div
          ref={containerRef}
          className={`space-y-5 transition duration-200 ${
            status === "loading" ? "hidden" : "block"
          } ${isObscured ? "blur-xl brightness-50" : ""}`}
        />

        {/* Window Blur / Screenshot Protection Overlay */}
        {isObscured && status === "ready" && (
          <div
            onClick={() => setIsObscured(false)}
            className="absolute inset-0 z-20 flex cursor-pointer flex-col items-center justify-center rounded-xl bg-slate-950/70 p-6 text-center backdrop-blur-md"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-amber-300">
              <EyeOff className="h-6 w-6" />
            </div>
            <p className="mt-3 text-base font-semibold text-white">
              Preview Paused for Content Protection
            </p>
            <p className="mt-1 max-w-sm text-xs text-slate-300">
              Click anywhere here to resume viewing the sample pages.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}