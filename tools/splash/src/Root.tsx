import { Composition } from 'remotion';
import { DURATION, Splash } from './Splash';

export const RemotionRoot: React.FC = () => {
  return <Composition id="Splash" component={Splash} durationInFrames={DURATION} fps={30} width={1920} height={1080} />;
};
