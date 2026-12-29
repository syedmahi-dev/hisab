import { useEffect, useRef } from 'react';
import { Animated, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

type Props = {
  unlocked: boolean;
  size?: number;
  color: string;
  animateOnMount?: boolean;
};

// Apple-inspired padlock glyph whose shackle smoothly lifts and swings open when unlocked.
export function LockGlyph({ unlocked, size = 28, color, animateOnMount = false }: Props) {
  const anim = useRef(new Animated.Value(unlocked && !animateOnMount ? 1 : 0)).current;

  useEffect(() => {
    const delay = animateOnMount && unlocked ? 110 : 0;
    const spring = Animated.spring(anim, {
      toValue: unlocked ? 1 : 0,
      stiffness: 320,
      damping: 19,
      mass: 0.78,
      useNativeDriver: true,
    });
    if (delay > 0) {
      const timer = setTimeout(() => spring.start(), delay);
      return () => {
        clearTimeout(timer);
        spring.stop();
      };
    }
    spring.start();
    return () => spring.stop();
  }, [unlocked, animateOnMount, anim]);

  // Separate JS-free transform wrapper for the shackle so rotation pivots cleanly.
  const shackleLift = anim.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.14] });
  const shackleRotate = anim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '26deg'] });
  const shackleShiftX = anim.interpolate({ inputRange: [0, 1], outputRange: [0, size * 0.08] });

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          width: size,
          height: size,
          transform: [
            { translateY: shackleLift },
            { translateX: shackleShiftX },
            { rotate: shackleRotate },
          ],
        }}
      >
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Path
            d="M7.5 11V7.6A4.5 4.5 0 0 1 16.5 7.6V11"
            fill="none"
            stroke={color}
            strokeWidth={2}
            strokeLinecap="round"
          />
        </Svg>
      </Animated.View>
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Rect x={5} y={10.8} width={14} height={10} rx={3.2} fill={color} fillOpacity={0.14} stroke={color} strokeWidth={1.85} />
        <Circle cx={12} cy={15.6} r={1.3} fill={color} />
      </Svg>
    </View>
  );
}
