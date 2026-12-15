import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { Alert } from './dialog';

/** Asks camera or library, returns picked image URIs (empty if cancelled). */
export function pickPhotos(opts: { multiple?: boolean; title?: string } = {}): Promise<string[]> {
  const fromLibrary = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], quality: 0.6, allowsMultipleSelection: !!opts.multiple, selectionLimit: opts.multiple ? 6 : 1,
    });
    return r.canceled ? [] : r.assets.map(a => a.uri);
  };
  // In Safari the file picker itself offers "Take Photo" and "Photo Library".
  if (Platform.OS === 'web') return fromLibrary();
  return new Promise(resolve => {
    const fromCamera = async () => {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) { Alert.alert('Camera is off', 'Allow camera access for Expo Go in iPhone Settings.'); return resolve([]); }
      const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.6 });
      resolve(r.canceled ? [] : r.assets.map(a => a.uri));
    };
    Alert.alert(opts.title ?? 'Add photos', undefined, [
      { text: 'Take photo', onPress: fromCamera },
      { text: 'Choose from library', onPress: () => { fromLibrary().then(resolve); } },
      { text: 'Cancel', style: 'cancel', onPress: () => resolve([]) },
    ]);
  });
}
