export default function GoogleSignInError() {
  return (
    <main className="mx-auto max-w-md space-y-4 p-6">
      <h1 className="text-xl font-semibold">Não foi possível entrar com o Google</h1>
      <p>Para vincular, entre com sua senha e escolha no Google a mesma conta que informou no formulário do painel.</p>
      <a className="underline" href="/login">Voltar ao login</a>
      <a className="ml-4 underline" href="/dashboard">Abrir o painel</a>
    </main>
  );
}
