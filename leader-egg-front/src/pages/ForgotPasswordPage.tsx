import { useState, type FormEvent } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { authApi } from '../api/auth.ts';
import { MuiButton, MuiTextField, MuiCard } from '../components/ui/index.ts';
import { IconEgg, IconWarning } from '../components/ui/icons.tsx';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Alert from '@mui/material/Alert';
import Link from '@mui/material/Link';

/** Public screen: asks for the account email and always shows the same confirmation. */
export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);
    try {
      await authApi.forgotPassword({ email });
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos procesar el pedido. Probá de nuevo más tarde.');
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
            Recuperá tu contraseña
          </Typography>
        </Box>

        {sent ? (
          <Alert severity="success">
            Si el correo está registrado, te enviamos un enlace para recuperar tu contraseña. Revisá tu bandeja de entrada.
          </Alert>
        ) : (
          <Box component="form" onSubmit={handleSubmit} sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <Typography variant="body2" color="text.secondary">
              Ingresá tu correo y te mandamos un enlace para elegir una contraseña nueva.
            </Typography>

            {error && (
              <Alert severity="error" icon={<IconWarning size={20} />}>
                {error}
              </Alert>
            )}

            <MuiTextField
              label="Correo electrónico"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />

            <MuiButton variant="primary" type="submit" fullWidth isLoading={isLoading} disabled={isLoading}>
              {isLoading ? 'Enviando...' : 'Enviar enlace'}
            </MuiButton>
          </Box>
        )}

        <Box sx={{ textAlign: 'center', mt: 4 }}>
          <Link component={RouterLink} to="/login" variant="body2">
            Volver a ingresar
          </Link>
        </Box>
      </MuiCard>
    </Box>
  );
}
