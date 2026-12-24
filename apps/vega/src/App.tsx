// Copyright Amazon.com, Inc. or its affiliates. All Rights Reserved.
// SPDX-License-Identifier: MIT-0

import React from 'react';
import {configureRemoteControl} from '@lucarne/shared-ui';
import VegaAppNavigator from './navigation/VegaAppNavigator';

configureRemoteControl();

export const App = () => {
  return <VegaAppNavigator />;
};
