import { useState, type FormEvent } from 'react';
import { Link as RouterLink, useSearchParams } from 'react-router-dom';
import { authApi } from '../api/auth.ts';
import { ApiError } from '../api/client.ts';
import { MuiButton, MuiTextField, MuiCard } from '../components/ui/index.ts';
import { IconEgg, IconWarning } from '../components/ui/icons.tsx';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Alert from '@mui/material/Alert';
import Link from '@mui/material/Link';

const MIN_PASSWORD_LENGTH = 8;
const REFUSAL = 'El enlace no es válido o ya venció.';

/** Public screen reached from the recovery email: `/reset-password?token=...`. */
export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [refused, setRefused] = useState(!token);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`);
      return;
    }
    if (password !== confirm) {
      setError('Las contraseñas no coinciden.');
      return;
    }

    setIsLoading(true);
    try {
      await authApi.resetPassword({ token: token ?? '', newPassword: password });
      setDone(true);
    } catch (err) {
      // 400 is the server's single refusal for unknown, used and expired links.
      if (err instanceof ApiError && err.status === 400) {
        setRefused(true);
      } else {
        setError(err instanceof Error ? err.message : 'No pudimos guardar la contraseña. Probá de nuevo.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '100vh',
        bgcolor: 'background.default',
        p: 2,
      }}
    >
      <MuiCard variant="elevated" sx={{ width: '100%', maxWidth: 400, p: 4 }}>
        <Box sx={{ textAlign: 'center', mb: 4 }}>
          <Box sx={{ mb: 2 }}>
            <IconEgg size={48} />
          </Box>
          <Typography variant="h5" sx={{ fontWeight: 700 }}>
            Elegí una contraseña nueva
          </Typography>
        </Box>

        {done ? (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <Alert severity="success">Tu contraseña se actualizó. Ya podés ingresar.</Alert>
            <Link component={RouterLink} to="/login" variant="body2" sx={{ textAlign: 'center' }}>
              Ingresar
            </Link>
          </Box>
        ) : refused ? (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <Alert severity="error" icon={<IconWarning size={20} />}>
              {REFUSAL}
            </Alert>
            <Link component={RouterLink} to="/forgot-password" variant="body2" sx={{ textAlign: 'center' }}>
              Pedí uno nuevo
            </Link>
          </Box>
        ) : (
          <Box component="form" onSubmit={handleSubmit} sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            {error && (
              <Alert severity="error" icon={<IconWarning size={20} />}>
                {error}
              </Alert>
            )}

            <MuiTextField
              label="Nueva contraseña"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
            />
            <MuiTextField
              label="Repetí la contraseña"
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
            />

            <MuiButton variant="primary" type="submit" fullWidth isLoading={isLoading} disabled={isLoading}>
              {isLoading ? 'Guardando...' : 'Guardar contraseña'}
            </MuiButton>
          </Box>
        )}
      </MuiCard>
    </Box>
  );
}
