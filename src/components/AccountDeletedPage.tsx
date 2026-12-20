import { CheckCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { dismissAccountDeleted } from '../utils/accountDeleted';

/** Calm full-page goodbye shown after an account is deleted. */
export function AccountDeletedPage(): JSX.Element {
  const { t, i18n } = useTranslation();
  return (
    <main
      dir={i18n.language === 'ar-SA' ? 'rtl' : 'ltr'}
      className="flex min-h-dvh w-full items-center justify-center bg-immigo-gray-50 p-6"
      data-testid="account-deleted-page"
    >
      <div className="w-full max-w-md rounded-2xl border border-immigo-gray-200 bg-star-white p-8 text-center shadow-md">
        <CheckCircle aria-hidden="true" className="mx-auto h-12 w-12 text-green-600" />
        <h1 className="mt-4 text-xl font-bold text-deep-navy">{t('account.delete.goodbye.title')}</h1>
        <p className="mt-3 text-sm leading-relaxed text-immigo-gray-600">{t('account.delete.goodbye.body')}</p>
        <div className="mt-6 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => dismissAccountDeleted('signup')}
            className="rounded-lg bg-art-blue-600 px-4 py-2.5 font-semibold text-star-white hover:bg-art-blue-700 focus:outline-none focus:ring-2 focus:ring-art-blue-500 focus:ring-offset-2"
          >
            {t('account.delete.goodbye.create')}
          </button>
          <button
            type="button"
            onClick={() => dismissAccountDeleted('login')}
            className="rounded-lg px-4 py-2.5 font-semibold text-art-blue-700 hover:bg-art-blue-50 focus:outline-none focus:ring-2 focus:ring-art-blue-500"
          >
            {t('account.delete.goodbye.signIn')}
          </button>
        </div>
      </div>
    </main>
  );
}
