import { useState, KeyboardEvent, ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Send } from 'lucide-react';
import { useDirection } from '../hooks/useDirection';

interface ChatInputProps {
  readonly onSendMessage: (message: string) => void;
  readonly disabled: boolean;
}

export function ChatInput({ onSendMessage, disabled }: ChatInputProps): JSX.Element {
  const { t } = useTranslation('conversation');
  const direction = useDirection();
  const [message, setMessage] = useState<string>('');

  const handleSendMessage = (): void => {
    const validatedText = message.trim();
    if (validatedText) {
      onSendMessage(validatedText);
      setMessage('');
    }
  };

  // FIXED: Replaced deprecated onKeyPress with modern, type-safe onKeyDown handling
  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleTextareaChange = (e: ChangeEvent<HTMLTextAreaElement>): void => {
    setMessage(e.target.value);
  };

  const isInputEmpty = !message.trim();

  return (
    <div className="p-2 md:p-4 bg-star-white" role="form" aria-label={t('chatInput.formLabel')}>
      <div className="relative">
        <textarea
          rows={2}
          dir={direction}
          className="w-full p-3 pr-14 border-2 border-immigo-gray-300 rounded-lg resize-none focus:outline-none focus:border-art-blue-600 disabled:bg-immigo-gray-100 disabled:cursor-not-allowed text-base text-deep-navy placeholder-immigo-gray-400 sm:text-sm"
          placeholder={disabled ? t('chatInput.disabledPlaceholder') : t('chatInput.placeholder')}
          value={message}
          onChange={handleTextareaChange}
          onKeyDown={handleKeyDown}
          disabled={disabled}
          aria-label={disabled ? t('chatInput.disabledAriaLabel') : t('chatInput.ariaLabel')}
          aria-disabled={disabled}
        />
        <button type="button"
          onClick={handleSendMessage}
          className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-art-blue-600 text-star-white hover:bg-art-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors duration-150"
          aria-label={t('workspace.center.send')}
          disabled={isInputEmpty || disabled}
        >
          <Send className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
