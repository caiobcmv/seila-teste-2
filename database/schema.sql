-- Banco: horas_complementares (crie com npm run db:create ou manualmente no PostgreSQL)

DROP TABLE IF EXISTS atividades_enviadas CASCADE;
DROP TABLE IF EXISTS regras_atividades CASCADE;
DROP TABLE IF EXISTS usuarios CASCADE;
DROP TABLE IF EXISTS cursos CASCADE;

CREATE TABLE cursos (
  id SERIAL PRIMARY KEY,
  nome_curso VARCHAR(255) NOT NULL,
  sigla VARCHAR(50),
  carga_horaria INT,
  duracao INT
);

CREATE TABLE usuarios (
  id SERIAL PRIMARY KEY,
  nome VARCHAR(255) NOT NULL,
  email VARCHAR(255) UNIQUE NOT NULL,
  senha TEXT NOT NULL,
  matricula VARCHAR(50),
  perfil VARCHAR(50) NOT NULL,
  curso_id INT REFERENCES cursos(id)
);

CREATE TABLE regras_atividades (
  id SERIAL PRIMARY KEY,
  curso_id INT NOT NULL REFERENCES cursos(id) ON DELETE CASCADE,
  nome_categoria VARCHAR(255) NOT NULL,
  limite_horas INT NOT NULL
);

CREATE TABLE atividades_enviadas (
  id SERIAL PRIMARY KEY,
  aluno_id INT NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  status VARCHAR(50) NOT NULL DEFAULT 'PENDENTE',
  horas_solicitadas INT,
  tipo_atividade VARCHAR(255),
  categoria VARCHAR(255),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ
);

CREATE INDEX idx_usuarios_curso ON usuarios(curso_id);
CREATE INDEX idx_usuarios_perfil ON usuarios(perfil);
CREATE INDEX idx_atividades_aluno ON atividades_enviadas(aluno_id);
