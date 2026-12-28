import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Mic, X } from 'lucide-react';
import { useDraggableOverlay } from '../hooks/useDraggableOverlay';
import { useFocusTrap } from '../hooks/useFocusTrap';

interface MicConsentModalProps {
  onAccept: () => void;
  onCancel: () => void;
  error?: string | null;
}

export const MicConsentModal: React.FC<MicConsentModalProps> = ({ onAccept, onCancel, error }) => {
  const { t, i18n } = useTranslation('conversation');
  const isArabic = i18n.language === 'ar-SA';
  const { overlayRef, handlePointerDown, handlePointerMove, handlePointerUp } = useDraggableOverlay<HTMLDivElement>();
  useFocusTrap(true, overlayRef);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onCancel]);

  return createPortal(
    <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-modal p-4 transition-opacity duration-300">
      <div ref={overlayRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="mic-consent-title" dir={isArabic ? 'rtl' : 'ltr'} className="bg-star-white rounded-2xl shadow-2xl w-full max-w-md flex flex-col transform transition-all duration-300 scale-95 animate-scale-in outline-none">
        <header
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="flex items-center justify-between p-6 border-b border-immigo-gray-200 flex-shrink-0 cursor-grab active:cursor-grabbing touch-none select-none"
        >
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-full bg-art-blue-50">
              <Mic className="w-5 h-5 text-art-blue-600" aria-hidden="true" />
            </div>
            <h2 id="mic-consent-title" className="text-xl font-bold text-deep-navy font-display">{t('workspace.voice.consentTitle')}</h2>
          </div>
          <button type="button" onClick={onCancel} aria-label={t('workspace.voice.cancel')} className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center p-2 rounded-full hover:bg-immigo-gray-100 transition-colors">
            <X className="w-6 h-6 text-immigo-gray-600" />
          </button>
        </header>

        <main className="p-6 text-sm text-immigo-gray-700 leading-relaxed space-y-3">
          <p>
            {t('workspace.voice.consentDescription')} <strong>{t('workspace.voice.consentOnDevice')}</strong>, {t('workspace.voice.consentTranscriptionSent')}
          </p>
          <p>
            <strong>{t('workspace.voice.consentAudioPrivacy')}</strong>
            {' '}{t('workspace.voice.consentPrivacyDetails')}
          </p>
          {error && <p className="text-art-red-600" role="alert">{error}</p>}
        </main>

        <footer className="p-6 border-t border-immigo-gray-200 flex justify-end gap-3 flex-shrink-0">
          <button type="button"
            onClick={onCancel}
            className="px-5 py-2 bg-immigo-gray-100 text-immigo-gray-700 font-semibold rounded-lg hover:bg-immigo-gray-200 transition-colors"
          >
            {t('workspace.voice.cancel')}
          </button>
          <button type="button"
            onClick={onAccept}
            data-testid="mic-consent-accept"
            className="px-5 py-2 bg-art-blue-600 text-star-white font-bold rounded-lg shadow-md hover:bg-art-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-art-blue-500 transition-transform transform hover:scale-105"
          >
            {t('workspace.voice.consentAccept')}
          </button>
        </footer>
      </div>
    </div>,
    document.body
  );
};

