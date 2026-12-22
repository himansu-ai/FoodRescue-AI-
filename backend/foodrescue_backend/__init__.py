try:
    import pymysql
    pymysql.install_as_MySQLdb()
except ImportError:
    # mysqlclient is installed natively and will be used directly by Django
    pass
