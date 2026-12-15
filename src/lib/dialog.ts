import { Alert as NativeAlert, Platform, type AlertButton } from 'react-native';

/**
 * Same API as React Native's Alert, but it also works in the web app
 * (React Native's Alert does nothing in a browser).
 */
export const Alert = {
  alert(title: string, message?: string, buttons?: AlertButton[]) {
    if (Platform.OS !== 'web') return NativeAlert.alert(title, message, buttons);
    const text = message ? `${title}\n\n${message}` : title;
    const actions = (buttons ?? []).filter(b => b.style !== 'cancel');
    const cancel = (buttons ?? []).find(b => b.style === 'cancel');
    if (!buttons?.length || actions.length === 0) {
      window.alert(text);
      cancel?.onPress?.();
      return;
    }
    if (actions.length === 1 && cancel) {
      if (window.confirm(text)) actions[0].onPress?.();
      else cancel.onPress?.();
      return;
    }
    window.alert(text);
    actions[0].onPress?.();
  },
};
