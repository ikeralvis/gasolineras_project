export default function Privacy() {
  return (
    <div className="min-h-screen bg-linear-to-br from-tg-b-f5f6ff via-tg-b-eef0ff to-tg-b-e9ecff py-10">
      <div className="max-w-4xl mx-auto px-4">
        <div className="bg-surface rounded-2xl border border-tg-l-e7e9fb shadow-sm p-6 md:p-8">
          <h1 className="text-3xl font-semibold text-tg-t-0f172a mb-2">Politica de privacidad</h1>
          <p className="text-sm text-fg-muted mb-6">Ultima actualizacion: 10 de septiembre de 2026</p>

          <section className="space-y-4 text-sm text-fg-2">
            <div>
              <h2 className="text-lg font-semibold text-tg-t-0f172a">Datos que recopilamos</h2>
              <p>
                Recopilamos datos de cuenta (correo, nombre) cuando el usuario se registra, asi como datos tecnicos
                anonimos para mejorar el rendimiento (por ejemplo, informacion de navegacion).
              </p>
              <p>
                Los datos de tu vehiculo y tu registro de repostajes se guardan con tu cuenta y se borran al eliminarla.
              </p>
            </div>

            <div>
              <h2 className="text-lg font-semibold text-tg-t-0f172a">Finalidad</h2>
              <p>
                Usamos los datos para ofrecer el servicio, personalizar la experiencia (como el combustible favorito) y
                mejorar la calidad de la plataforma. No vendemos datos a terceros.
              </p>
            </div>

            <div>
              <h2 className="text-lg font-semibold text-tg-t-0f172a">Cookies y almacenamiento local</h2>
              <p>
                Usamos unicamente cookies y almacenamiento local tecnicos, estrictamente necesarios para el
                funcionamiento del servicio que solicitas, por lo que no requieren tu consentimiento previo (art. 22.2
                LSSI y considerando 25 de la Directiva ePrivacy). En concreto:
              </p>
              <ul className="list-disc pl-5 mt-2 space-y-1">
                <li>
                  <strong>Cookie de sesion (authToken):</strong> httpOnly, creada al iniciar sesion para mantenerte
                  identificado. Caduca automaticamente.
                </li>
                <li>
                  <strong>Almacenamiento local del token de sesion:</strong> en algunos navegadores (por ejemplo
                  Safari/iOS, que bloquea cookies entre dominios) guardamos el token de acceso en el almacenamiento
                  local del navegador como alternativa a la cookie, con la misma finalidad.
                </li>
                <li>
                  <strong>Ultima ubicacion en el mapa:</strong> guardamos en tu navegador las ultimas coordenadas que
                  compartiste para evitar pedirte la ubicacion de nuevo en cada visita. Puedes borrarlo limpiando los
                  datos del sitio en tu navegador.
                </li>
              </ul>
              <p className="mt-2">
                No utilizamos cookies ni scripts de analitica, publicidad o redes sociales de terceros. Si esto
                cambiase en el futuro, te pediriamos tu consentimiento explicito antes de activarlos.
              </p>
            </div>

            <div>
              <h2 className="text-lg font-semibold text-tg-t-0f172a">Base legal</h2>
              <p>
                El tratamiento se basa en el consentimiento del usuario y en la ejecucion del servicio solicitado.
              </p>
            </div>

            <div>
              <h2 className="text-lg font-semibold text-tg-t-0f172a">Conservacion</h2>
              <p>
                Conservamos los datos mientras la cuenta este activa. Puedes solicitar la eliminacion en cualquier
                momento.
              </p>
            </div>

            <div>
              <h2 className="text-lg font-semibold text-tg-t-0f172a">Derechos del usuario</h2>
              <p>
                Puedes ejercer derechos de acceso, rectificacion, supresion, limitacion y portabilidad escribiendo a
                iker.a@opendeusto.es.
              </p>
            </div>

            <div>
              <h2 className="text-lg font-semibold text-tg-t-0f172a">Seguridad</h2>
              <p>
                Aplicamos medidas tecnicas y organizativas para proteger la informacion frente a accesos no autorizados.
              </p>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
