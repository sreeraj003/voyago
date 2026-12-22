import { useColorScheme } from 'react-native';

/** Drawn from the Western Ghats before sunrise: wet green hills, mist, and marigold. */
const light = {
  background: '#F3F7F5',
  field: '#FFFFFF',
  text: '#12302D',
  muted: '#50685F',
  line: '#7C958C',
  track: '#E1EAE6',
  selected: '#FFFFFF',
  link: '#0B5E53',
  action: '#F5A524',
  onAction: '#231803',
  danger: '#B0281C',
  scene: {
    sky: ['#2C6E75', '#E9A25B', '#FBD9A0'],
    sun: '#FFF1CF',
    ridges: ['#C98F63', '#7C8A72', '#3F6F63', '#1E4F49', '#0F3B3A'],
  },
};

const dark: typeof light = {
  background: '#0B1C1B',
  field: '#122A28',
  text: '#E8F1ED',
  muted: '#A0B8B0',
  line: '#5F7D75',
  track: '#16312E',
  selected: '#2F5650',
  link: '#F7BC5A',
  action: '#F5A524',
  onAction: '#231803',
  danger: '#FF9D90',
  scene: {
    sky: ['#081A24', '#17434B', '#5C6E63'],
    sun: '#E9E6D2',
    ridges: ['#33594F', '#254B45', '#193B38', '#102C2B', '#0B1F1E'],
  },
};

export type Theme = typeof light;

export const font = {
  regular: 'AnekLatin_400Regular',
  medium: 'AnekLatin_500Medium',
  bold: 'AnekLatin_700Bold',
  display: 'AnekLatin_800ExtraBold',
};

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}
