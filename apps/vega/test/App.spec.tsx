/**
 * Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
 * SPDX-License-Identifier: MIT-0
 */

import 'react-native';
import {fireEvent, render, screen} from '@testing-library/react-native';
import * as React from 'react';

import {colors} from '@lucarne/shared-ui';
import {App} from '../src/App';

describe('App', () => {
  it('démarre sur l’écran hello, aux textes de lucarne', async () => {
    render(<App />);
    expect(await screen.findByTestId('hello-screen')).toBeTruthy();
    expect(screen.getByText('Relier lucarne à Plex')).toBeTruthy();
    expect(screen.getByText('Commencer')).toBeTruthy();
    expect(screen.getByLabelText('lucarne')).toBeTruthy();
  });

  it('donne le focus au bouton au lancement, avec un seul bouton nommé', async () => {
    render(<App />);
    await screen.findByTestId('hello-screen');
    expect(screen.getAllByRole('button')).toHaveLength(1);
    expect(screen.getByRole('button', {name: 'Commencer'})).toBeTruthy();
    expect(
      screen.getByRole('header', {name: 'Relier lucarne à Plex'}),
    ).toBeTruthy();
    expect(screen.getByRole('image', {name: 'lucarne'})).toBeTruthy();
    const style = [screen.getByText('Commencer').props.style].flat(Infinity);
    expect(Object.assign({}, ...style).color).toBe(colors.onFocusFill);
  });

  it('Commencer affiche le code PIN et le QR code de plex.tv/link', async () => {
    globalThis.fetch = jest.fn(
      async () =>
        ({
          ok: true,
          status: 201,
          json: async () => ({
            id: 42,
            code: 'AB12',
            expiresIn: 900,
            authToken: null,
          }),
        }) as Response,
    ) as jest.Mock;
    render(<App />);
    await screen.findByTestId('hello-screen');
    fireEvent(
      screen.getByRole('button', {name: 'Commencer'}),
      'accessibilityAction',
      {nativeEvent: {actionName: 'activate'}},
    );
    expect(await screen.findByTestId('connexion-code')).toBeTruthy();
    expect(screen.getByText('AB12')).toBeTruthy();
    expect(
      screen.getByRole('image', {name: 'QR code vers plex.tv/link'}),
    ).toBeTruthy();
  });
});
