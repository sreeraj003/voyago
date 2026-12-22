import { StyleSheet } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useTheme } from '@/lib/theme';

const RIDGES = [
  'M0 470 L90 430 L170 455 L270 385 L350 430 L450 370 L560 440 L650 400 L800 455 V1000 H0 Z',
  'M0 520 L110 480 L220 515 L330 450 L430 505 L540 455 L660 510 L800 470 V1000 H0 Z',
  'M0 580 C120 520 210 560 300 535 S470 500 560 560 S720 540 800 520 V1000 H0 Z',
  'M0 660 C130 600 240 610 360 650 S600 610 800 600 V1000 H0 Z',
  'M0 770 C180 700 330 720 470 750 S690 730 800 700 V1000 H0 Z',
];
// The road narrows as it climbs. The nearest ridge hides its first bend.
const ROAD =
  'M330 1000 C380 900 610 860 560 790 C520 735 330 745 350 690 C366 648 500 655 492 622 C486 598 420 598 432 575 L438 575 C430 596 510 594 514 622 C518 662 396 656 392 690 C388 730 640 725 660 800 C680 880 560 920 540 1000 Z';
const CENTRE_LINE =
  'M435 1000 C480 905 640 875 612 795 C584 728 360 740 371 690 C380 652 508 660 503 622 C499 600 426 598 435 575';

/** Decorative, so it is hidden from screen readers. The strip shows only the road and near hills. */
export function RidgeScene({ strip = false }: { strip?: boolean }) {
  const { scene, action } = useTheme();
  return (
    <Svg
      style={StyleSheet.absoluteFill}
      width="100%"
      height="100%"
      viewBox={strip ? '0 585 800 270' : '0 0 800 1000'}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
    >
      <Defs>
        <LinearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={scene.sky[0]} />
          <Stop offset="0.36" stopColor={scene.sky[1]} />
          <Stop offset="0.5" stopColor={scene.sky[2]} />
        </LinearGradient>
      </Defs>
      <Rect width="800" height="1000" fill="url(#sky)" />
      <Circle cx="500" cy="385" r="46" fill={scene.sun} />
      {RIDGES.map((d, i) => (
        <Path key={d} d={d} fill={scene.ridges[i]} />
      ))}
      <Path d={ROAD} fill="#2B3B3C" />
      <Path d={CENTRE_LINE} stroke={action} strokeWidth="4" strokeDasharray="20 16" fill="none" />
    </Svg>
  );
}
