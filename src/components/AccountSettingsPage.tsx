import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiClient } from '../services/apiClient';
import { ArrowLeft, User, Lock, Share2, AlertTriangle, X, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { amplifyOutputs } from '../config/amplifyOutputs';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { markAccountDeleted } from '../utils/accountDeleted';
import { useDraggableOverlay } from '../hooks/useDraggableOverlay';
import { getDefaultTimeZoneForState, getTimeZoneLabel, US_STATES, US_TIME_ZONES } from '../utils/usLocation';

interface AccountSettingsPageProps {
  onNavigateBack: () => void;
  isDesktop: boolean;
  onOpenSubscription?: () => void;
}

type SettingsView = 'profile' | 'security' | 'connections' | 'delete';

export const AccountSettingsPage = ({ onNavigateBack, isDesktop, onOpenSubscription }: AccountSettingsPageProps): JSX.Element => {
  const { t, i18n } = useTranslation();
  const isArabic = i18n.language === 'ar-SA';
  const [activeView, setActiveView] = useState<SettingsView>('profile');
  const modalRef = useFocusTrap(true);
  const { handlePointerDown, handlePointerMove, handlePointerUp } = useDraggableOverlay<HTMLDivElement>(modalRef);
  const { user, profile, session, logout, updateProfile, updatePassword, userSettings, updateUserSettings } = useAuth();
  const [fullName, setFullName] = useState(() => profile?.full_name || (user?.user_metadata?.full_name as string) || '');
  const [locationState, setLocationState] = useState(userSettings.location_state ?? '');
  const [accountTimezone, setAccountTimezone] = useState(userSettings.account_timezone ?? getDefaultTimeZoneForState(userSettings.location_state));
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteTyped, setDeleteTyped] = useState('');

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onNavigateBack();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onNavigateBack]);

  const handleDeleteAccount = async () => {
    if (!session?.access_token) {
      setDeleteError(t('account.delete.mustSignIn'));
      return;
    }
    setDeleting(true);
    setDeleteError(null);
    try {
      const dynamicGatewayUrl = amplifyOutputs?.custom?.apiBaseUrl;
      const client = new ApiClient(session.access_token, dynamicGatewayUrl);
      await client.deleteAccount();
      // Show the goodbye page first so the old workspace never flashes.
      markAccountDeleted();
      await logout().catch(() => undefined);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : t('account.delete.failed'));
      setDeleting(false);
    }
  };

  // Dynamically map authenticated credentials out of the live session layer
  const userEmail = user?.email || '';
  const userFullName = profile?.full_name || (user?.user_metadata?.full_name as string) || '';

  const handleProfileSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextName = fullName.trim() || userFullName;
    if (!nextName.trim()) {
      setProfileMessage(t('account.profile.fullNameRequired'));
      return;
    }
    if (!locationState) {
      setProfileMessage(t('account.profile.locationRequired'));
      return;
    }
    setProfileSaving(true);
    setProfileMessage(null);
    try {
      await updateProfile(nextName);
      await updateUserSettings({ location_state: locationState, account_timezone: accountTimezone });
      setProfileMessage(t('account.profile.saved'));
    } catch (err) {
      setProfileMessage(err instanceof Error ? err.message : t('account.profile.saveFailed'));
    } finally {
      setProfileSaving(false);
    }
  };

  const handlePasswordSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPasswordMessage(null);
    if (newPassword.length < 8) {
      setPasswordMessage(t('account.security.minLength'));
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMessage(t('account.security.mismatch'));
      return;
    }
    setPasswordSaving(true);
    try {
      await updatePassword(newPassword);
      setNewPassword('');
      setConfirmPassword('');
      setPasswordMessage(t('account.security.updated'));
    } catch (err) {
      setPasswordMessage(err instanceof Error ? err.message : t('account.security.updateFailed'));
    } finally {
      setPasswordSaving(false);
    }
  };

  const renderContent = () => {
    switch (activeView) {
      case 'profile':
        return (
          <div className="space-y-6">
            <h2 className="text-2xl font-bold text-deep-navy">{t('account.profile.title')}</h2>
            <p className="text-immigo-gray-600">{t('account.profile.description')}</p>
            <form className="space-y-4" onSubmit={handleProfileSubmit}>
              <div>
                <label htmlFor="name" className="block text-sm font-medium text-immigo-gray-700">{t('account.profile.fullName')}</label>
                <input
                  type="text"
                  id="name"
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  className="mt-1 block w-full rounded-md border-immigo-gray-300 shadow-sm focus:border-art-blue-500 focus:ring-art-blue-500"
                />
              </div>
              <div>
                <label htmlFor="account-location-state" className="block text-sm font-medium text-immigo-gray-700">{t('account.profile.locationState')}</label>
                <select
                  id="account-location-state"
                  value={locationState}
                  onChange={(event) => {
                    const nextState = event.target.value;
                    setLocationState(nextState);
                    setAccountTimezone(getDefaultTimeZoneForState(nextState));
                  }}
                  className="mt-1 block w-full rounded-md border-immigo-gray-300 shadow-sm focus:border-art-blue-500 focus:ring-art-blue-500"
                  required
                >
                  <option value="">{t('auth.selectState')}</option>
                  {US_STATES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="account-timezone" className="block text-sm font-medium text-immigo-gray-700">{t('account.profile.sessionTimezone')}</label>
                <select
                  id="account-timezone"
                  value={accountTimezone}
                  onChange={(event) => setAccountTimezone(event.target.value)}
                  className="mt-1 block w-full rounded-md border-immigo-gray-300 shadow-sm focus:border-art-blue-500 focus:ring-art-blue-500"
                  required
                >
                  {US_TIME_ZONES.map((timeZone) => (
                    <option key={timeZone} value={timeZone}>{getTimeZoneLabel(timeZone, i18n.language)}</option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-immigo-gray-600">{t('account.profile.sessionTimezoneHelp')}</p>
              </div>
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-immigo-gray-700">{t('account.profile.email')}</label>
                <input
                  type="email"
                  id="email"
                  value={userEmail}
                  disabled
                  className="mt-1 block w-full rounded-md border-immigo-gray-300 shadow-sm bg-immigo-gray-100 cursor-not-allowed"
                  dir="ltr"
                />
              </div>
              {profileMessage && <p className="text-sm text-immigo-gray-600" role="status">{profileMessage}</p>}
              <button type="submit" disabled={profileSaving} className="px-4 py-2 bg-art-blue-600 text-white rounded-md font-semibold hover:bg-art-blue-700 disabled:opacity-60">
                {profileSaving ? t('account.profile.saving') : t('account.profile.save')}
              </button>
            </form>
            {onOpenSubscription && (
              <div className="border-t border-immigo-gray-200 pt-4">
                <button
                  type="button"
                  onClick={onOpenSubscription}
                  className="px-4 py-2 bg-immigo-gray-100 text-deep-navy rounded-md font-semibold hover:bg-immigo-gray-200"
                >
                  {t('menu.manageSubscription')}
                </button>
              </div>
            )}
          </div>
        );
      case 'security':
        return (
          <div className="space-y-6">
            <h2 className="text-2xl font-bold text-deep-navy">{t('account.security.title')}</h2>
            <p className="text-immigo-gray-600">{t('account.security.description')}</p>
            <form className="space-y-4" onSubmit={handlePasswordSubmit}>
              <div>
                <label htmlFor="new-password" className="block text-sm font-medium text-immigo-gray-700">{t('account.security.newPassword')}</label>
                <div className="relative mt-1">
                  <input type={showNewPassword ? 'text' : 'password'} id="new-password" autoComplete="new-password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className={`block w-full rounded-md border-immigo-gray-300 shadow-sm focus:border-art-blue-500 focus:ring-art-blue-500 ${isArabic ? 'ps-12' : 'pe-12'}`} dir="ltr" />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((visible) => !visible)}
                    aria-label={t(showNewPassword ? 'passwordVisibility.hide' : 'passwordVisibility.show')}
                    aria-controls="new-password"
                    className="absolute end-2 top-1/2 -translate-y-1/2 rounded p-1 text-immigo-gray-500 hover:text-immigo-gray-700 focus:outline-none focus:ring-2 focus:ring-art-blue-500"
                  >
                    {showNewPassword
                      ? <EyeOff className="w-5 h-5" aria-hidden="true" />
                      : <Eye className="w-5 h-5" aria-hidden="true" />}
                  </button>
                </div>
              </div>
              <div>
                <label htmlFor="confirm-password" className="block text-sm font-medium text-immigo-gray-700">{t('account.security.confirmPassword')}</label>
                <div className="relative mt-1">
                  <input type={showConfirmPassword ? 'text' : 'password'} id="confirm-password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className={`block w-full rounded-md border-immigo-gray-300 shadow-sm focus:border-art-blue-500 focus:ring-art-blue-500 ${isArabic ? 'ps-12' : 'pe-12'}`} dir="ltr" />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((visible) => !visible)}
                    aria-label={t(showConfirmPassword ? 'passwordVisibility.hide' : 'passwordVisibility.show')}
                    aria-controls="confirm-password"
                    className="absolute end-2 top-1/2 -translate-y-1/2 rounded p-1 text-immigo-gray-500 hover:text-immigo-gray-700 focus:outline-none focus:ring-2 focus:ring-art-blue-500"
                  >
                    {showConfirmPassword
                      ? <EyeOff className="w-5 h-5" aria-hidden="true" />
                      : <Eye className="w-5 h-5" aria-hidden="true" />}
                  </button>
                </div>
              </div>
              {passwordMessage && <p className="text-sm text-immigo-gray-600" role="status">{passwordMessage}</p>}
              <button type="submit" disabled={passwordSaving} className="px-4 py-2 bg-art-blue-600 text-white rounded-md font-semibold hover:bg-art-blue-700 disabled:opacity-60">
                {passwordSaving ? t('account.security.updating') : t('account.security.update')}
              </button>
            </form>
          </div>
        );
      case 'connections':
        return (
          <div className="space-y-6">
            <h2 className="text-2xl font-bold text-deep-navy">{t('account.connections.title')}</h2>
            <p className="text-immigo-gray-600">{t('account.connections.description')}</p>
            <div className="space-y-4">
              <div className="flex items-center justify-between p-4 border border-immigo-gray-200 rounded-md">
                <span>{t('account.connections.google')}</span>
                <span className="text-sm text-immigo-gray-500">{t('account.connections.unavailable')}</span>
              </div>
              <div className="flex items-center justify-between p-4 border border-immigo-gray-200 rounded-md">
                <span>{t('account.connections.facebook')}</span>
                <span className="text-sm text-immigo-gray-500">{t('account.connections.unavailable')}</span>
              </div>
            </div>
          </div>
        );
      case 'delete':
        return (
          <div className="space-y-6">
            <h2 className="text-2xl font-bold text-art-red-700">{t('account.delete.title')}</h2>
            <p className="text-immigo-gray-600">{t('account.delete.description')}</p>
            {deleteError && (
              <div className="text-art-red-700 text-sm p-3 bg-art-red-50 rounded-lg">{deleteError}</div>
            )}
            {!confirmDelete ? (
              <button type="button"
                onClick={() => setConfirmDelete(true)}
                className="px-4 py-2 bg-art-red-600 text-white rounded-md font-semibold hover:bg-art-red-700"
              >
                {t('account.delete.button')}
              </button>
            ) : (
              <div className="space-y-3 p-4 border border-art-red-200 rounded-lg bg-art-red-50">
                <p className="text-sm font-semibold text-art-red-700">{t('account.delete.confirm')}</p>
                <ul className="list-disc ps-5 text-sm text-art-red-700">
                  <li>{t('account.delete.includes.conversations')}</li>
                  <li>{t('account.delete.includes.results')}</li>
                  <li>{t('account.delete.includes.progress')}</li>
                  <li>{t('account.delete.includes.reports')}</li>
                </ul>
                <label className="block text-sm text-art-red-700">
                  {t('account.delete.typePrompt')}
                  <input
                    type="text"
                    value={deleteTyped}
                    onChange={event => setDeleteTyped(event.target.value)}
                    disabled={deleting}
                    autoComplete="off"
                    data-testid="delete-confirm-input"
                    className="mt-1 block w-full rounded-md border border-art-red-300 bg-white px-3 py-2 text-deep-navy"
                  />
                </label>
                <div className="flex gap-3">
                  <button type="button"
                    onClick={handleDeleteAccount}
                    disabled={deleting || deleteTyped.trim() !== 'DELETE'}
                    className="px-4 py-2 bg-art-red-600 text-white rounded-md font-semibold hover:bg-art-red-700 disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    {deleting ? t('account.delete.deleting') : t('account.delete.yes')}
                  </button>
                  <button type="button"
                    onClick={() => { setConfirmDelete(false); setDeleteError(null); setDeleteTyped(''); }}
                    disabled={deleting}
                    className="px-4 py-2 bg-immigo-gray-100 text-immigo-gray-700 rounded-md font-semibold hover:bg-immigo-gray-200 disabled:opacity-60"
                  >
                    {t('account.delete.cancel')}
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      default:
        return null;
    }
  };

  const containerClasses = isDesktop
    ? "fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-modal p-4"
    : "h-dvh w-screen bg-immigo-gray-100 flex flex-col font-sans";

  const contentClasses = isDesktop
    ? "bg-star-white rounded-2xl shadow-2xl w-full max-w-4xl flex flex-col max-h-[90vh] overflow-hidden"
    : "flex-1 bg-immigo-gray-100 flex flex-col";

  const headerClasses = isDesktop
    ? "flex items-center justify-between p-6 border-b border-immigo-gray-200"
    : "flex items-center p-4 border-b border-immigo-gray-200 bg-star-white shadow-md flex-shrink-0";

  // Fixed layout typo from (lg => string function) back to a single string identifier
  const mainContentClasses = "flex-1 p-6 overflow-y-auto";

  return (
    <div dir={isArabic ? 'rtl' : 'ltr'} className={containerClasses}>
      <div ref={modalRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="account-settings-title" className={`${contentClasses} outline-none`}>
        <header
          onPointerDown={isDesktop ? handlePointerDown : undefined}
          onPointerMove={isDesktop ? handlePointerMove : undefined}
          onPointerUp={isDesktop ? handlePointerUp : undefined}
          onPointerCancel={isDesktop ? handlePointerUp : undefined}
          className={`${headerClasses} ${isDesktop ? 'cursor-grab active:cursor-grabbing touch-none select-none' : ''}`}
        >
          {!isDesktop && (
            <button type="button" onClick={onNavigateBack} aria-label={t('account.close')} className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center p-2 rounded-full hover:bg-immigo-gray-100 text-immigo-gray-600">
              <ArrowLeft className={`w-6 h-6 ${isArabic ? 'rotate-180' : ''}`} />
            </button>
          )}
          <h1 id="account-settings-title" className={`font-bold text-deep-navy ${isDesktop ? 'text-2xl font-display' : `text-xl ${isArabic ? 'mr-4' : 'ml-4'} font-display`}`}>{t('account.title')}</h1>
          {isDesktop && (
            <button type="button" onClick={onNavigateBack} aria-label={t('account.close')} className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center p-2 rounded-full hover:bg-immigo-gray-100">
              <X className="w-6 h-6 text-immigo-gray-600" />
            </button>
          )}
        </header>
        <div className={mainContentClasses}>
          <div className="lg:grid lg:grid-cols-12 gap-8">
            <nav className="lg:col-span-3">
              <ul className="space-y-1">
                <li><button type="button" onClick={() => setActiveView('profile')} className={`w-full text-start flex items-center p-3 rounded-lg font-semibold ${activeView === 'profile' ? 'bg-immigo-gray-200' : 'hover:bg-immigo-gray-200'}`}><User className="w-5 h-5 me-3" /> {t('account.profile.tab')}</button></li>
                <li><button type="button" onClick={() => setActiveView('security')} className={`w-full text-start flex items-center p-3 rounded-lg font-semibold ${activeView === 'security' ? 'bg-immigo-gray-200' : 'hover:bg-immigo-gray-200'}`}><Lock className="w-5 h-5 me-3" /> {t('account.security.tab')}</button></li>
                <li><button type="button" onClick={() => setActiveView('connections')} className={`w-full text-start flex items-center p-3 rounded-lg font-semibold ${activeView === 'connections' ? 'bg-immigo-gray-200' : 'hover:bg-immigo-gray-200'}`}><Share2 className="w-5 h-5 me-3" /> {t('account.connections.tab')}</button></li>
                <li><button type="button" onClick={() => setActiveView('delete')} className={`w-full text-start flex items-center p-3 rounded-lg font-semibold text-art-red-700 dark:text-art-red-300 ${activeView === 'delete' ? 'bg-art-red-50' : 'hover:bg-art-red-50'}`}><AlertTriangle className="w-5 h-5 me-3" /> {t('account.delete.tab')}</button></li>
              </ul>
            </nav>
            <main className="lg:col-span-9 mt-6 lg:mt-0">
              <div className="bg-star-white p-8 rounded-lg shadow">
                {renderContent()}
              </div>
            </main>
          </div>
        </div>
      </div>
    </div>
  );
};
