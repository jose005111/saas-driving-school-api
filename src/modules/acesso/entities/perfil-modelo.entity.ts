import { Entity, Column, PrimaryColumn } from 'typeorm';

@Entity('perfil_modelo')
export class PerfilModelo {
  @PrimaryColumn({ type: 'varchar', name: 'chave', length: 40 })
  chave!: string;

  @Column({ type: 'varchar', name: 'nome', length: 100 })
  nome!: string;

  @Column({ type: 'varchar', name: 'descricao', length: 300, nullable: true })
  descricao!: string | null;

  @Column({ type: 'boolean', name: 'protegido' })
  protegido!: boolean;

  @Column({ type: 'smallint', name: 'ordem' })
  ordem!: number;
}
