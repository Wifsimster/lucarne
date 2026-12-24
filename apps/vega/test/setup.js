require('@shopify/flash-list/jestSetup');

jest.mock('@amazon-devices/react-native-w3cmedia', () => {
  const {View} = require('react-native');
  return {
    VideoPlayer: jest.fn().mockImplementation(() => ({
      initialize: jest.fn(() => Promise.resolve()),
      deinitialize: jest.fn(() => Promise.resolve()),
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      play: jest.fn(),
      pause: jest.fn(),
    })),
    KeplerVideoSurfaceView: View,
    KeplerCaptionsView: View,
  };
});

jest.mock('@amazon-devices/react-native-async-storage__async-storage', () =>
  require('@amazon-devices/react-native-async-storage__async-storage/jest/async-storage-mock'),
);

jest.mock('@amazon-devices/react-native-svg', () => {
  const {View} = require('react-native');
  const names = [
    'Svg',
    'Defs',
    'G',
    'Rect',
    'Path',
    'ClipPath',
    'Image',
    'LinearGradient',
    'Stop',
    'SvgUri',
    'SvgXml',
  ];
  const parts = Object.fromEntries(names.map((name) => [name, View]));
  return {__esModule: true, default: View, ...parts};
});

jest.mock('@amazon-devices/kepler-media-controls', () => ({}), {
  virtual: false,
});

jest.mock(
  '@amazon-devices/react-native-kepler/Libraries/Utilities/BackHandler.kepler',
  () => ({
    __esModule: true,
    default: {
      addEventListener: jest.fn(() => ({remove: jest.fn()})),
      exitApp: jest.fn(),
    },
  }),
);

jest.mock(
  '@amazon-devices/react-native-kepler/Libraries/Utilities/Dimensions',
  () => {
    const tv = {fontScale: 1, height: 1080, scale: 1, width: 1920};
    return {
      __esModule: true,
      default: {
        get: () => tv,
        set: jest.fn(),
        addEventListener: jest.fn(() => ({remove: jest.fn()})),
      },
    };
  },
);
