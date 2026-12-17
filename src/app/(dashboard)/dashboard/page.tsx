import prisma from '@/lib/prisma';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { getAuthenticatedUser } from '@/lib/auth';
import { CarService } from '@/services/car-service';
import { DashboardService } from '@/services/dashboard-service';
import { SELECTED_CAR_COOKIE } from '@/lib/selected-car';
import DashboardClient from './dashboard-client';

/**
 * Server component: o carro selecionado vem do cookie que o CarProvider grava,
 * então dá para montar o dashboard já com os números — sem esperar o JS baixar,
 * hidratar e só então pedir /api/cars/[id]/dashboard.
 */
export default async function DashboardPage() {
  const user = await getAuthenticatedUser();
  if (!user) redirect('/login');

  const cookieStore = await cookies();
  const cookieCarId = cookieStore.get(SELECTED_CAR_COOKIE)?.value || null;

  const [cars, account] = await Promise.all([
    CarService.list(user.id),
    prisma.user.findUnique({ where: { id: user.id }, select: { googleSubject: true } }),
  ]);
  const googleLink = account && !account.googleSubject ? <GoogleAccountLink /> : null;
  if (cars.length === 0) {
    return <><DashboardClient initialCarId={null} initialData={null} />{googleLink}</>;
  }

  // Cookie ausente ou apontando para carro removido: cai no primeiro,
  // o mesmo critério que o CarProvider usa no cliente.
  const carId = cars.some((c) => c.id === cookieCarId) ? cookieCarId! : cars[0].id;

  const data = await DashboardService.getDashboardData(carId, user.id).catch(() => null);

  return (
    <>
    <DashboardClient
      initialCarId={carId}
      initialData={data ? JSON.parse(JSON.stringify(data)) : null}
    />
    {googleLink}
    </>
  );
}


function GoogleAccountLink() {
  return (
    <form method="post" action="/api/auth/google" className="mt-5">
      <h2 className="font-semibold">Vincular conta do Google</h2>
      <p className="mb-3 text-sm text-muted-foreground">Confirme sua senha do RodaNexo para abrir este mesmo cadastro com o Google.</p>
      <label className="mb-3 block text-sm">E-mail da conta Google
        <input name="googleEmail" type="email" autoComplete="email" maxLength={254} required className="mt-1 block w-full max-w-xs rounded-lg border px-3 py-2" />
      </label>
      <label className="mb-3 block text-sm">Senha atual do RodaNexo
        <input name="password" type="password" autoComplete="current-password" maxLength={200} required className="mt-1 block w-full max-w-xs rounded-lg border px-3 py-2" />
      </label>
      <button className="rounded-lg border px-4 py-2 text-sm font-medium" type="submit">Vincular conta do Google</button>
    </form>
  );
}
