import { Alert, AlertButton, AlertOptions, Platform } from 'react-native';

/**
 * Cross-platform alert helper.
 * React Native Web's Alert.alert is a no-op, so on web we fall back to
 * window.confirm (for multi-action/destructive prompts) or window.alert.
 */
export function showAlert(
  title: string,
  message?: string,
  buttons?: AlertButton[],
  options?: AlertOptions
): void {
  if (Platform.OS !== 'web') {
    Alert.alert(title, message, buttons, options);
    return;
  }

  const text = message ? `${title}\n\n${message}` : title;

  if (typeof window === 'undefined') {
    return;
  }

  if (buttons && buttons.length > 1) {
    const confirmed = window.confirm(text);
    if (confirmed) {
      const actionBtn =
        buttons.find((b) => b.style !== 'cancel' && typeof b.onPress === 'function') ||
        buttons[buttons.length - 1];
      actionBtn?.onPress?.();
    } else {
      const cancelBtn = buttons.find((b) => b.style === 'cancel');
      cancelBtn?.onPress?.();
    }
    return;
  }

  window.alert(text);
  buttons?.[0]?.onPress?.();
}
