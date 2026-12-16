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

import { Dialog } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { Button, DialogActions, DialogContent, DialogContentText } from '@mui/material';

interface BulkDeleteDialogProps {
  open: boolean;
  count: number;
  isDeleting: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

export function BulkDeleteDialog({
  open,
  count,
  isDeleting,
  onClose,
  onConfirm,
}: BulkDeleteDialogProps) {
  return (
    <Dialog open={open} maxWidth="sm" onClose={onClose} title="Uninstall Multiple Apps">
      <DialogContent>
        <DialogContentText>
          Are you sure you want to uninstall {count} {count === 1 ? 'release' : 'releases'}?
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button disabled={isDeleting} onClick={onClose}>
          {isDeleting ? 'Close' : 'No'}
        </Button>
        <Button disabled={isDeleting} onClick={onConfirm} color="error">
          {isDeleting ? 'Deleting...' : 'Yes'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
