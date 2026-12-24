import { gradient, gradientImage, gradientStyle } from '@lucarne/shared-ui';

describe('voiles du thème', () => {
  it('rend un jeton gradient en linear-gradient pour experimental_backgroundImage', () => {
    expect(gradientImage('heroSide')).toBe(
      'linear-gradient(to right, rgba(13, 16, 23, 0.92) 0%, rgba(13, 16, 23, 0.8) 58%, rgba(13, 16, 23, 0) 86%)',
    );
    expect(gradientImage('heroBottom')).toBe(
      'linear-gradient(to bottom, rgba(13, 16, 23, 0) 40%, rgba(13, 16, 23, 0.86) 72%, rgba(13, 16, 23, 1) 100%)',
    );
  });

  it('chaque voile du thème a un style prêt à poser', () => {
    for (const name of Object.keys(gradient) as (keyof typeof gradient)[]) {
      expect(gradientStyle(name).experimental_backgroundImage).toBe(gradientImage(name));
    }
  });
});
