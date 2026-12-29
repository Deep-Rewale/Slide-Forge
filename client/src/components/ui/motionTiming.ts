// The production CSS optimizer can serialize e.g. 240ms as .24s.
export function motionTiming(element: HTMLElement) {
  const style = getComputedStyle(element);
  function duration(token: 'fast' | 'state' | 'enter') {
    const value = style.getPropertyValue(`--motion-${token}`).trim();
    return parseFloat(value) * (value.endsWith('ms') ? 1 : 1000);
  }
  return { duration, easing: style.getPropertyValue('--motion-ease').trim() };
}
