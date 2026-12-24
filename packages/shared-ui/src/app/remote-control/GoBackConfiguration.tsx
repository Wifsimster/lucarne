import React, { useCallback } from 'react';
import { useNavigation } from '@react-navigation/native';
import { useBackAction } from '../../hooks/useBackAction';

export const GoBackConfiguration: React.FC = () => {
  const navigation = useNavigation();

  const goBack = useCallback(() => {
    if (!navigation.canGoBack()) return false;
    navigation.goBack();
    return true;
  }, [navigation]);

  useBackAction(goBack);

  return null;
};
