// src/components/AppLoadingOverlay.tsx
import React from 'react';
import { useTranslation } from 'react-i18next';

interface AppLoadingOverlayProps {
    isLoading: boolean;
}

const AppLoadingOverlay: React.FC<AppLoadingOverlayProps> = ({ isLoading }) => {
    const { t } = useTranslation('conversation');

    if (!isLoading) {
        return null;
    }

    const bars = Array.from({ length: 5 });

    return (
        <div role="status" aria-busy="true" aria-live="polite" className="fixed inset-0 bg-gray-900 bg-opacity-80 backdrop-blur-sm flex flex-col items-center justify-center z-modal transition-opacity duration-300">
            <div className="text-white text-2xl font-bold mb-4">{t('loading.title')}</div>
            
            {/* Waveform Animation */}
            <div className="flex items-center justify-center space-x-2 h-10">
                {bars.map((_, i) => {
                    return (
                        <div
                            key={i}
                            className="w-2 rounded-full bg-blue-500"
                            style={{
                                height: '100%',
                                animation: `wave 1.2s ease-in-out infinite`,
                                animationDelay: `${i * 0.2}s`,
                            }}
                        ></div>
                    );
                })}
            </div>

            <div className="text-gray-400 text-sm mt-2">{t('loading.hint')}</div>
        </div>
    );
};

export default AppLoadingOverlay;
