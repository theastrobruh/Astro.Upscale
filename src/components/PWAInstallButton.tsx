import React, { useState } from 'react';
import { Download, Smartphone, CheckCircle2 } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return (
      <div className="flex items-center gap-2 text-xs text-teal-300">
        <CheckCircle2 className="w-4 h-4 shrink-0" />
        <span>Installed Standalone</span>
      </div>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-teal-400 to-teal-500 text-slate-950 font-semibold hover:brightness-110 active:scale-[0.98] transition whitespace-nowrap shrink-0 min-h-[44px] ${
          compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-sm'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Install Offline App</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={`flex items-center justify-center gap-2 rounded-xl border border-teal-400/30 bg-teal-400/10 text-teal-200 font-medium hover:bg-teal-400/20 active:scale-[0.98] transition whitespace-nowrap shrink-0 min-h-[44px] ${
          compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-sm'
        }`}
      >
        <Smartphone className="w-4 h-4 shrink-0" />
        <span>{isIOS ? 'Install on iOS' : 'Offline App Guide'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-[#1E3A5F] bg-[#0B172B] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-lg font-semibold text-slate-100">
              {isIOS ? 'Install on iPhone / iPad' : 'Run VelaScale Offline'}
            </h3>
            {isIOS ? (
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                1. Tap the <strong className="text-teal-300">Share</strong> button in Safari&apos;s toolbar.
                <br />
                2. Scroll down and tap <strong className="text-teal-300">Add to Home Screen</strong>.
                <br />
                3. Launch from your home screen for standalone offline 4K upscaling.
              </p>
            ) : (
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                VelaScale caches its shaders and interface locally via its service worker. Use your
                browser&apos;s address-bar <strong className="text-teal-300">Install App</strong> icon
                or menu to run it as a standalone desktop or mobile window completely offline.
              </p>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-teal-400 text-slate-950 text-sm font-semibold hover:brightness-110 transition"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
