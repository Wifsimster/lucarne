// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0

const {getDefaultConfig, mergeConfig} = require('@react-native/metro-config');
const path = require('path');

const benchExts = require('./bench-exts')(process.env);

const config = {
  watchFolders: [
    path.resolve(__dirname, '../../packages/shared-ui'),
    path.resolve(__dirname, '../../packages/plex'),
  ],
  resolver: {
    unstable_enableSymlinks: true,
    sourceExts: [
      ...benchExts,
      'vega.tsx',
      'vega.ts',
      'vega.js',
      'tsx',
      'ts',
      'jsx',
      'js',
      'json',
    ],
    nodeModulesPaths: [
      path.resolve(__dirname, 'node_modules'),
      path.resolve(__dirname, '../../node_modules'),
    ],
    extraNodeModules: (function () {
      const modules = {
        react: path.resolve(__dirname, 'node_modules/react'),
        'react-native': path.resolve(__dirname, 'node_modules/react-native'),
        '@babel/runtime': path.resolve(
          __dirname,
          'node_modules/@babel/runtime',
        ),
      };

      const navigationMappings = {
        '@react-navigation/native': '@amazon-devices/react-navigation__native',
        '@react-navigation/native-stack':
          '@amazon-devices/react-navigation__native-stack',
        '@react-navigation/core': '@amazon-devices/react-navigation__core',
        '@react-navigation/routers':
          '@amazon-devices/react-navigation__routers',
        '@react-navigation/elements':
          '@amazon-devices/react-navigation__elements',
      };

      const systemMappings = {
        'react-native-gesture-handler':
          '@amazon-devices/react-native-gesture-handler',
        'react-native-reanimated': '@amazon-devices/react-native-reanimated',
        'react-native-worklets': '@amazon-devices/react-native-worklets',
        'react-native-safe-area-context':
          '@amazon-devices/react-native-safe-area-context',
        'react-native-screens': '@amazon-devices/react-native-screens',
        'react-native-svg': '@amazon-devices/react-native-svg',
        '@react-native-async-storage/async-storage':
          '@amazon-devices/react-native-async-storage__async-storage',
      };

      Object.keys(navigationMappings).forEach((key) => {
        const target = path.resolve(
          __dirname,
          'node_modules',
          navigationMappings[key],
        );
        modules[key] = target;
      });

      Object.keys(systemMappings).forEach((key) => {
        const target = path.resolve(
          __dirname,
          'node_modules',
          systemMappings[key],
        );
        modules[key] = target;
      });

      return modules;
    })(),
    resolverMainFields: ['react-native', 'browser', 'main'],
    platforms: ['kepler', 'native', 'ios', 'android', 'tv'],
    blockList: [
      new RegExp(
        path
          .resolve(__dirname, '../..', 'node_modules', '@react-navigation')
          .replace(/[/\\]/g, '[/\\\\]'),
      ),
      new RegExp(
        path
          .resolve(
            __dirname,
            '../..',
            'node_modules',
            'react-native-gesture-handler',
          )
          .replace(/[/\\]/g, '[/\\\\]'),
      ),
      new RegExp(
        path
          .resolve(
            __dirname,
            '../..',
            'node_modules',
            'react-native-reanimated',
          )
          .replace(/[/\\]/g, '[/\\\\]'),
      ),
      new RegExp(
        path
          .resolve(__dirname, '../..', 'node_modules', 'react-native-screens')
          .replace(/[/\\]/g, '[/\\\\]'),
      ),
      new RegExp(
        path
          .resolve(
            __dirname,
            '../..',
            'node_modules',
            'react-native-safe-area-context',
          )
          .replace(/[/\\]/g, '[/\\\\]'),
      ),
    ],
  },
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
