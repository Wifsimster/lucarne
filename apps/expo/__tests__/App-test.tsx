import { render, screen } from '@testing-library/react-native';
import App from '../App';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: jest.fn(), hideAsync: jest.fn() }));

describe('App (Expo)', () => {
  it('démarre sur l’écran hello, aux couleurs et aux polices des jetons', async () => {
    render(<App />);
    const hello = await screen.findByTestId('hello-screen');
    expect(hello).toHaveStyle({ backgroundColor: '#0D1017' });
    expect(screen.getByText('Relier lucarne à Plex')).toHaveStyle({
      color: '#F4F1EC',
      fontFamily: 'InterDisplay-SemiBold',
    });
    expect(screen.getByText('Commencer')).toBeTruthy();
    expect(screen.getByLabelText('lucarne')).toBeTruthy();
  });
});
