/*
 * Copyright 2026 The Kubernetes Authors
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { CallbackActionOptions, useTranslation } from '@kinvolk/headlamp-plugin/lib';
import {
  ActionButton,
  AuthVisible,
  ButtonStyle,
  ViewButton,
} from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { KubeObject } from '@kinvolk/headlamp-plugin/lib/lib/k8s/KubeObject';
import { useState } from 'react';

interface EditConfigButtonProps {
  resource: KubeObject;
  options?: CallbackActionOptions;
  buttonStyle?: ButtonStyle;
  afterConfirm?: () => void;
  handleClick: () => void;
}

export function EditConfigButton(props: EditConfigButtonProps) {
  const { t } = useTranslation();
  const [isReadOnly, setIsReadOnly] = useState(false);

  const { resource, buttonStyle, handleClick } = props;

  if (!resource) {
    return null;
  }

  if (isReadOnly) {
    return <ViewButton item={resource} />;
  }

  return (
    <AuthVisible
      item={resource}
      authVerb="update"
      onError={(err: Error) => {
        console.error(`Error while getting authorization for edit button in ${resource}:`, err);
        setIsReadOnly(true);
      }}
      onAuthResult={({ allowed }) => {
        setIsReadOnly(!allowed);
      }}
    >
      <ActionButton
        description={t('Config Editor')}
        buttonStyle={buttonStyle}
        onClick={handleClick}
        icon="mdi:file-document-edit"
      />
    </AuthVisible>
  );
}
