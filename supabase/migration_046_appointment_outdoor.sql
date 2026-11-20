-- "All'aperto" su un appuntamento (item 3, Meteo Preventivo): solo gli
-- eventi marcati così vengono controllati contro la pioggia prevista per
-- quel giorno, mai un'ipotesi indovinata dal titolo.
alter table appointments add column if not exists outdoor boolean not null default false;
