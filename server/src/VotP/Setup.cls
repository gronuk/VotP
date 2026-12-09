/// Creates the /votp web application. Run once, in the USER namespace.
Class VotP.Setup Extends %RegisteredObject
{

ClassMethod Run() As %Status
{
    set namespace = $namespace
    new $namespace
    set $namespace = "%SYS"

    set p("NameSpace") = namespace
    set p("DispatchClass") = "VotP.REST"
    set p("AutheEnabled") = 64          // unauthenticated: local development only
    set p("MatchRoles") = ":%DB_USER"
    set p("Enabled") = 1

    if ##class(Security.Applications).Exists("/votp") {
        set sc = ##class(Security.Applications).Modify("/votp", .p)
    } else {
        set sc = ##class(Security.Applications).Create("/votp", .p)
    }
    write $select($$$ISOK(sc): "Web application /votp is ready", 1: $system.Status.GetErrorText(sc)), !
    quit sc
}

}
