import React, { useEffect, useState } from "react";
import { Animated, Easing } from "react-native";

/** Aparición con fundido y desplazamiento vertical, opcionalmente retrasada (`delay` en ms). */
export default function AnimatedEntrance({
  children,
  delay = 0,
  distance = 18,
  duration = 520,
  style,
}) {
  // useState con inicializador: el Animated.Value se crea una sola vez por montaje.
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });

    animation.start();

    return () => animation.stop();
  }, [delay, duration, progress]);

  return (
    <Animated.View
      style={[
        {
          opacity: progress,
          transform: [
            {
              translateY: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [distance, 0],
              }),
            },
          ],
        },
        style,
      ]}
    >
      {children}
    </Animated.View>
  );
}
