# Thermia Online

Bomba de calor Thermia: temperaturas, agua caliente, alarmas.

## Instalación

1. En Gladys, abra **Integraciones** y luego la tienda de integraciones externas.
2. Busque **Thermia Online** y pulse **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

Abra la pestaña **Configuración** e introduzca el correo y la contraseña de su cuenta Thermia Online (online.thermia.se) y el intervalo de actualización (300 s por defecto, mínimo un minuto). **Probar la cuenta** comprueba la conexión. La integración lee la nube: no se necesita acceso local.

## Uso

Abra **Descubrimiento**: cada bomba de calor de la cuenta aparece como un dispositivo con las temperaturas exterior, interior, de agua caliente y de consigna, un interruptor **Refuerzo de agua caliente**, un indicador **En línea** y un indicador **Alarma activa**. Añádalo a sus paneles.

## Escenas y paneles

- Disparadores: **Alarma activada** (variable `title`) y **Bomba de calor sin conexión**, emitidos al cambiar el estado.
- Acciones: **Actualizar datos de Thermia** y **Ajustar refuerzo de agua caliente** (bomba, activado o no).
- Widget **Bomba de calor**: temperaturas en vivo, botón de refuerzo y botón de actualizar.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad Gladys](https://community.gladysassistant.com) o abra una incidencia en el [repositorio de GitHub](https://github.com/gboulvin/gladys-thermia-online/issues).
