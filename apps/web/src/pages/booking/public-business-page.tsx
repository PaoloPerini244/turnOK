import { ReceiptUpload } from './receipt-upload.tsx';
import type { CreatedBooking, CustomField, PublicBusiness, Slot } from '@turnok/shared';
import {
  Alert,
  Avatar,
  Button,
  Card,
  Col,
  DatePicker,
  Descriptions,
  Flex,
  Form,
  Input,
  InputNumber,
  Radio,
  Result,
  Row,
  Select,
  Spin,
  Typography,
  theme,
} from 'antd';
import type { Dayjs } from 'dayjs';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { useMe } from '../../api/accounts.ts';
import { useCreateBooking, usePublicBusiness } from '../../api/bookings.ts';
import { ApiError, showFieldErrors } from '../../api/client.ts';
import { AppShell } from '../../components/app-shell.tsx';
import { pesos } from '../panel/panel-context.ts';
import { timeOf, todayIn, whenLabel } from './format.ts';
import { SlotPicker } from './slot-picker.tsx';

/** Página pública del negocio (`/:slug`): se ve sin cuenta; al confirmar se pide entrar (D11). */
export function PublicBusinessPage() {
  const { slug = '' } = useParams();
  const page = usePublicBusiness(slug);

  if (page.isPending) {
    return (
      <AppShell>
        <Flex align="center" justify="center" style={{ minHeight: '50vh' }}>
          <Spin />
        </Flex>
      </AppShell>
    );
  }
  if (page.isError) {
    return (
      <AppShell>
        <Result
          status="404"
          title="No encontramos este negocio"
          subTitle="Revisá el enlace o pedile al negocio el nuevo."
          extra={<Link to="/">Ir al inicio</Link>}
        />
      </AppShell>
    );
  }
  return <BookingFlow slug={slug} data={page.data} />;
}

function BookingFlow({ slug, data }: { slug: string; data: PublicBusiness }) {
  const { business, services, resources, customFields } = data;
  // La elección queda en la URL: si hay que entrar o crear la cuenta, se vuelve al mismo punto.
  const [params, setParams] = useSearchParams();
  const serviceId = params.get('servicio') ?? undefined;
  const resourceId = params.get('recurso') ?? undefined;
  const startsAt = params.get('hora') ?? undefined;
  const slotResource = params.get('con') ?? undefined;
  const today = todayIn(business.timezone);
  const date = params.get('fecha') ?? today;
  const [created, setCreated] = useState<CreatedBooking | null>(null);
  const { token } = theme.useToken();

  const update = (changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value === undefined) next.delete(key);
      else next.set(key, value);
    }
    setParams(next, { replace: true });
  };

  const service = services.find((s) => s.id === serviceId);
  const offered = resources.filter((r) => serviceId && r.serviceIds.includes(serviceId));
  const chosenResource = resources.find((r) => r.id === (resourceId ?? slotResource));

  return (
    <AppShell maxWidth={960}>
      <Flex vertical gap="large">
        <Flex gap="middle" align="center">
          <Avatar size={72} src={business.photoUrl ?? undefined} alt="">
            {business.name.slice(0, 1)}
          </Avatar>
          <div>
            <Typography.Title level={2} style={{ margin: 0 }}>
              {business.name}
            </Typography.Title>
            {business.address && (
              <Typography.Text type="secondary">{business.address}</Typography.Text>
            )}
          </div>
        </Flex>
        {business.description && (
          <Typography.Paragraph>{business.description}</Typography.Paragraph>
        )}

        {created ? (
          <Confirmation created={created} />
        ) : (
          <>
            <Card title="1. Elegí el servicio">
              {services.length === 0 ? (
                <Typography.Text type="secondary">
                  Este negocio todavía no cargó sus servicios.
                </Typography.Text>
              ) : (
                <Radio.Group
                  value={serviceId}
                  onChange={(e) =>
                    update({
                      servicio: String(e.target.value),
                      recurso: undefined,
                      hora: undefined,
                      con: undefined,
                    })
                  }
                  style={{ width: '100%' }}
                >
                  <Row gutter={[12, 12]}>
                    {services.map((s) => (
                      <Col key={s.id} xs={24} md={12}>
                        <Radio
                          value={s.id}
                          style={{
                            width: '100%',
                            height: '100%',
                            padding: 12,
                            borderRadius: token.borderRadius,
                            border: `1px solid ${
                              s.id === serviceId ? token.colorPrimary : token.colorBorderSecondary
                            }`,
                          }}
                        >
                          <strong>{s.name}</strong> · {s.durationMinutes} min
                          {s.priceCents > 0 && ` · ${pesos(s.priceCents)}`}
                          {s.description && (
                            <Typography.Paragraph type="secondary" style={{ margin: 0 }}>
                              {s.description}
                            </Typography.Paragraph>
                          )}
                        </Radio>
                      </Col>
                    ))}
                  </Row>
                </Radio.Group>
              )}
            </Card>

            {service && (
              <Card title="2. Elegí día y horario">
                <Flex vertical gap="middle">
                  {offered.length > 1 && (
                    <Select
                      value={resourceId ?? ''}
                      onChange={(value) =>
                        update({ recurso: value || undefined, hora: undefined, con: undefined })
                      }
                      options={[
                        { value: '', label: 'Con cualquiera' },
                        ...offered.map((r) => ({ value: r.id, label: r.name })),
                      ]}
                      style={{ maxWidth: 280 }}
                      aria-label="Con quién"
                    />
                  )}
                  <SlotPicker
                    slug={slug}
                    serviceId={service.id}
                    resourceId={resourceId}
                    date={date}
                    minDate={today}
                    onDateChange={(fecha) => update({ fecha, hora: undefined, con: undefined })}
                    selected={startsAt}
                    onSelect={(slot: Slot) =>
                      update({ hora: slot.startsAt, con: resourceId ?? slot.resourceIds[0] })
                    }
                  />
                </Flex>
              </Card>
            )}

            {service && startsAt && chosenResource && (
              <ConfirmCard
                slug={slug}
                serviceId={service.id}
                resourceId={chosenResource.id}
                startsAt={startsAt}
                summary={`${service.name} con ${chosenResource.name}, ${whenLabel(startsAt)}`}
                customFields={customFields}
                bookingInfo={business.bookingInfoText}
                onBooked={setCreated}
                onSlotTaken={(alternative) =>
                  update(
                    alternative
                      ? {
                          fecha: alternative.startsAt.slice(0, 10),
                          hora: alternative.startsAt,
                          con: resourceId ?? alternative.resourceIds[0],
                        }
                      : { hora: undefined, con: undefined },
                  )
                }
              />
            )}
          </>
        )}
      </Flex>
    </AppShell>
  );
}

type Answers = Record<string, string | number | Dayjs | undefined>;

function ConfirmCard({
  slug,
  serviceId,
  resourceId,
  startsAt,
  summary,
  customFields,
  bookingInfo,
  onBooked,
  onSlotTaken,
}: {
  slug: string;
  serviceId: string;
  resourceId: string;
  startsAt: string;
  summary: string;
  customFields: PublicBusiness['customFields'];
  bookingInfo: string | null;
  onBooked: (created: CreatedBooking) => void;
  onSlotTaken: (alternative: Slot | undefined) => void;
}) {
  const me = useMe();
  const navigate = useNavigate();
  const [form] = Form.useForm<Answers>();
  const create = useCreateBooking();
  // Una clave por intento: si se reintenta el mismo pedido, la API devuelve el mismo turno.
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [alternatives, setAlternatives] = useState<Slot[]>([]);

  const here = `${location.pathname}${location.search}`;

  const submit = (values: Answers) => {
    const customAnswers = Object.fromEntries(
      Object.entries(values)
        .filter(([, value]) => value !== undefined && value !== '')
        .map(([id, value]) => [
          id,
          typeof value === 'object' && value !== null ? value.format('YYYY-MM-DD') : value,
        ]),
    ) as Record<string, string | number>;
    create.mutate(
      {
        input: { businessSlug: slug, serviceId, resourceId, startsAt, customAnswers },
        idempotencyKey,
      },
      {
        onSuccess: onBooked,
        onError: (error) => {
          setIdempotencyKey(crypto.randomUUID());
          if (error instanceof ApiError && error.code === 'SLOT_TAKEN') {
            const details = error.details as { alternatives?: Slot[] } | undefined;
            setAlternatives(details?.alternatives ?? []);
            onSlotTaken(undefined);
            return;
          }
          showFieldErrors(form, error);
        },
      },
    );
  };

  return (
    <Card title="3. Confirmá el turno">
      <Flex vertical gap="middle">
        <Typography.Text strong>{summary}</Typography.Text>
        {bookingInfo && <Alert type="info" showIcon title={bookingInfo} />}
        {alternatives.length > 0 && (
          <Alert
            type="warning"
            showIcon
            title="Ese horario se acaba de tomar. Estos están libres:"
            description={
              <Flex wrap gap="small" style={{ marginTop: 8 }}>
                {alternatives.map((slot) => (
                  <Button
                    key={slot.startsAt}
                    onClick={() => {
                      setAlternatives([]);
                      onSlotTaken(slot);
                    }}
                  >
                    {whenLabel(slot.startsAt)}
                  </Button>
                ))}
              </Flex>
            }
          />
        )}
        {me.data ? (
          <Form form={form} layout="vertical" onFinish={submit} disabled={create.isPending}>
            {customFields.map((field) => (
              <Form.Item
                key={field.id}
                name={field.id}
                label={field.label}
                rules={[{ required: field.required, message: `Completá «${field.label}»` }]}
              >
                <FieldInput field={field} />
              </Form.Item>
            ))}
            {create.isError &&
              !(create.error instanceof ApiError && create.error.code === 'SLOT_TAKEN') && (
                <Alert
                  type="error"
                  showIcon
                  title={create.error.message}
                  style={{ marginBottom: 16 }}
                />
              )}
            <Button type="primary" htmlType="submit" loading={create.isPending} size="large">
              Reservar a las {timeOf(startsAt)}
            </Button>
          </Form>
        ) : (
          <Flex vertical gap="small">
            <Typography.Text>
              Para reservar necesitás entrar con tu cuenta de turnOK.
            </Typography.Text>
            <Flex gap="small" wrap>
              <Button
                type="primary"
                onClick={() => void navigate(`/entrar?next=${encodeURIComponent(here)}`)}
              >
                Entrar y reservar
              </Button>
              <Button onClick={() => void navigate(`/registro?next=${encodeURIComponent(here)}`)}>
                Crear cuenta
              </Button>
            </Flex>
          </Flex>
        )}
      </Flex>
    </Card>
  );
}

function FieldInput({
  field,
  ...props
}: {
  field: CustomField | PublicBusiness['customFields'][number];
}) {
  if (field.type === 'NUMBER') return <InputNumber style={{ width: 200 }} {...props} />;
  if (field.type === 'DATE') return <DatePicker format="DD/MM/YYYY" {...props} />;
  if (field.type === 'SELECT') {
    return (
      <Select
        options={(field.options ?? []).map((o) => ({ value: o, label: o }))}
        style={{ maxWidth: 320 }}
        {...props}
      />
    );
  }
  return <Input maxLength={500} {...props} />;
}

function Confirmation({ created }: { created: CreatedBooking }) {
  const { booking, payment } = created;
  const pending = booking.status === 'PENDING_PAYMENT';
  const navigate = useNavigate();
  const [sent, setSent] = useState(false);
  return (
    <Result
      status={pending ? 'warning' : 'success'}
      title={pending ? 'Reservaste: falta la seña para confirmar' : '¡Turno confirmado!'}
      subTitle={`${booking.serviceName} con ${booking.resourceName}, ${whenLabel(booking.startsAt)}. Te mandamos un mail con los detalles.`}
      extra={[
        <Button key="mine" type="primary" onClick={() => void navigate('/mis-turnos')}>
          Ver mis turnos
        </Button>,
        <Button key="ics" href={`/api/v1/me/bookings/${booking.id}/calendar.ics`}>
          Agregar al calendario
        </Button>,
      ]}
    >
      {pending && payment && (
        <Descriptions
          column={1}
          bordered
          size="small"
          title="Datos para la transferencia"
          items={[
            { key: 'amount', label: 'Monto', children: pesos(booking.amountDueCents) },
            { key: 'alias', label: 'Alias', children: payment.alias ?? '—' },
            { key: 'cbu', label: 'CBU/CVU', children: payment.cbu ?? '—' },
            { key: 'holder', label: 'Titular', children: payment.holder ?? '—' },
            ...(booking.paymentDueAt
              ? [{ key: 'due', label: 'Hasta', children: whenLabel(booking.paymentDueAt) }]
              : []),
            ...(payment.policyText
              ? [{ key: 'policy', label: 'Política de seña', children: payment.policyText }]
              : []),
          ]}
        />
      )}
      {pending && (
        <div style={{ marginTop: 16 }}>
          <ReceiptUpload
            booking={
              sent
                ? { ...booking, receipt: { status: 'PENDING_REVIEW', rejectReason: null } }
                : booking
            }
            onSent={() => setSent(true)}
          />
        </div>
      )}
    </Result>
  );
}
